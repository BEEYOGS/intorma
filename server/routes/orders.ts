/**
 * Order route handlers (customer-facing):
 * - POST /api/orders — buat pesanan baru
 * - GET  /api/orders/:code — lacak pesanan berdasarkan kode
 * - POST /api/orders/:code/payment-proof — kirim bukti transfer manual
 */
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { configRepo } from '../lib/config-store';
import { logger } from '../logger';
import { formatStudioWhatsAppOrderCreated } from '../../src/lib/gateway-config';
import { sendWhatsAppMessage } from '../gateways/whatsapp';
import { notifyAdmins, notifyCustomer } from '../gateways/notifications';
import { calculatePromoDiscount, calculateQuote } from '../../src/lib/pricing';
import {
  cancelReasonError,
  cancelRequestBlocker,
  normalizeCancelReason,
} from '../../src/lib/cancellation';
import { isValidCode, normalizeCode, normalizeWA, rupiah } from '../../src/lib/format';
import { STATUS_META } from '../../src/lib/status';
import type { OrderMessage, QuoteSnapshot } from '../../src/lib/types';
import {
  formatProofDecisionWhatsApp,
  formatProofPublishedWhatsApp,
  latestProof,
  normalizeProofFeedback,
  normalizeProofLink,
  normalizeProofNote,
  proofFeedbackError,
  proofLinkError,
  proofNoteError,
} from '../../src/lib/proofs';
import {
  MESSAGE_BODY_MAX,
  messageBodyError,
  messageSnippet,
  normalizeMessageBody,
} from '../../src/lib/messages';
import { buildCustomerProfile, isOrderOwnedBy } from '../../src/lib/customer';
import { buildTrackingTimeline } from '../../src/lib/tracking-timeline';
import { checkAdminAnyPermission, verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { orderLookupLimiter, writeLimiter } from '../lib/rate-limit';
import { createOrderRequestSchema } from '../lib/request-schemas';
import { uploadFileAccessToken } from '../gateways/drive';

/** Pola kode upload (lihat routes/drive.ts: `u` + sesi + timestamp base36). */
const ATTACHMENT_CODE_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

/**
 * Tambahkan URL bertanda tangan pada metadata lampiran pesan pesanan.
 *
 * Kode upload bukan rahasia; unduhan harus lewat `?t=<HMAC>` yang hanya
 * diberikan kepada pembaca percakapan yang berhak.
 */
function withOrderAttachmentUrl(message: OrderMessage): OrderMessage {
  if (!message.attachment) return message;
  return {
    ...message,
    attachment: {
      ...message.attachment,
      url: `/api/upload/${message.attachment.code}?t=${uploadFileAccessToken(message.attachment.code)}`,
    },
  };
}

export function mountOrderRoutes(app: express.Express): void {
  // Create new order
  app.post('/api/orders', writeLimiter(), async (req, res) => {
    const parsedBody = createOrderRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'Data pesanan tidak valid.' });
    }
    const body = parsedBody.data;
    const services = await storeRepo.getServices(false);
    const service = services.find((s) => s.id === body.serviceId && s.active);
    if (!service) {
      return res.status(400).json({ error: 'Layanan tidak ditemukan atau sedang nonaktif.' });
    }

    const name = body.name;
    const wa = normalizeWA(body.wa);
    const brief = body.brief;
    const fileLink = body.fileLink;
    const fileName = body.fileName;
    const promoInput = body.promoCode.toUpperCase();
    const deadlineAt = body.deadlineAt || null;

    if (!wa) {
      return res.status(400).json({ error: 'Nomor WhatsApp tidak valid (contoh: 081234567890).' });
    }
    if (service.category === 'design' && !body.designAck) {
      return res.status(400).json({ error: 'Centang persetujuan spesifikasi paket desain sebelum mengirim.' });
    }
    if (service.requires_file && !fileLink && !fileName && brief.length < 10) {
      return res.status(400).json({
        error: 'Layanan cetak memerlukan link file siap cetak atau catatan spesifikasi di brief.',
      });
    }

    let subtotal: number | null = null;
    let total: number | null = null;
    let discountAmount = 0;
    let appliedPromo = '';
    let snapshot: QuoteSnapshot | null = null;
    let qty: number | null = null;
    let widthCm: number | null = null;
    let heightCm: number | null = null;
    let unitRate: number | null = null;

    if (service.price_from > 0) {
      const quote = calculateQuote(service, {
        qty: body.qty,
        widthCm: body.widthCm,
        heightCm: body.heightCm,
        selected: body.selected,
      });
      if (quote.error || quote.price == null) {
        return res.status(400).json({ error: quote.error || 'Spesifikasi belum lengkap.' });
      }
      subtotal = quote.price;
      total = quote.price;
      snapshot = quote.snapshot;
      qty = quote.qty;
      widthCm = quote.snapshot?.width_cm ?? null;
      heightCm = quote.snapshot?.height_cm ?? null;
      unitRate = quote.unitRate;

      if (promoInput) {
        const promo = await storeRepo.findPromoByCode(promoInput);
        const promoRes = calculatePromoDiscount(promo, subtotal);
        if (!promoRes.error && promo) {
          discountAmount = promoRes.discount;
          total = Math.max(0, subtotal - discountAmount);
          appliedPromo = promo.code;
        }
      }
    }

    const newOrder = await storeRepo.createOrder({
      service,
      name,
      wa,
      brief,
      fileLink,
      fileName: fileName || undefined,
      qty,
      widthCm,
      heightCm,
      unitRate,
      subtotal,
      discountAmount,
      promoCode: appliedPromo,
      total,
      deadlineAt,
      snapshot,
    });

    await storeRepo.upsertCustomer({ wa: newOrder.wa, name: newOrder.name }).catch(
      logger.swallow(null, { msg: 'upsert customer failed (create order)', fields: { orderCode: newOrder.code } }),
    );

    // Klaim berkas unggahan untuk pesanan ini.
    //
    // Pada pesanan PERTAMA, pelanggan memilih berkas sebelum pesanan ada,
    // jadi tidak ada baris pesanan yang bisa dijadikan bukti kepemilikan.
    // Server menandai berkas itu `claimable` selama satu jam saat diunggah;
    // di sini berkas tersebut dipakai SEKALI untuk pesanan ini. Klaim hanya
    // berhasil bila: berkas ada, belum kedaluwarsa, dan belum pernah diklaim.
    // Bila gagal (mis. tautan Drive luar atau berkas sudah dipakai), pesanan
    // TETAP dibuat — berkas tetap tersimpan di kolom tautan, tidak hilang.
    if (fileLink) {
      const uploadCode = /\/api\/upload\/([A-Za-z0-9_-]{4,40})/.exec(String(fileLink))?.[1];
      if (uploadCode) {
        await storeRepo.claimUpload(uploadCode, newOrder.code).catch(
          logger.swallow(false, { msg: 'claim upload failed', fields: { orderCode: newOrder.code, uploadCode } }),
        );
      }
    }

 await storeRepo.addAudit('pelanggan', 'ORDER_CREATED', newOrder.code, `${name} memesan ${service.name}`);

    const env = getEnv();
    if (env.waConfigured) {
      const trackUrl = `${env.siteUrl}/lacak/${newOrder.code}`;
      const customerMsg = formatStudioWhatsAppOrderCreated({
        code: newOrder.code,
        name: newOrder.name,
        service: newOrder.service_label,
        total: newOrder.price,
        deadlineAt: newOrder.deadline_at,
        trackUrl,
      });
      const waCust = await sendWhatsAppMessage(newOrder.wa, customerMsg);
      await storeRepo.enqueueWaOutbox(newOrder.wa, customerMsg, `order-${newOrder.code}`, waCust.ok, waCust.error);
      if (env.adminWaNumber && env.adminWaNumber !== newOrder.wa) {
        const adminMsg = `Pesanan baru ${newOrder.code}\n${newOrder.name} (${newOrder.wa})\n${newOrder.service_label}`;
        const waAdm = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
        await storeRepo.enqueueWaOutbox(env.adminWaNumber, adminMsg, `admin-${newOrder.code}`, waAdm.ok, waAdm.error);
      }
    }

    await notifyAdmins({
      title: `Pesanan baru ${newOrder.code}`,
      body: `${newOrder.name} • ${newOrder.service_label} • ${rupiah(newOrder.price)}`,
      url: '/admin/pesanan',
      tag: `order-${newOrder.code}`,
      data: { kind: 'order-created', orderCode: newOrder.code },
    });

    const trackingToken = await storeRepo.getOrderAccessToken(newOrder.code).catch(() => null);
    const trackingUrl = trackingToken ? `/track/${trackingToken}` : undefined;

    res.status(201).json({ order: newOrder, trackingToken: trackingToken ?? undefined, trackingUrl });
  });

  // Public tokenized order tracking (non-sequential random token, PII redacted).
  app.get('/api/track/:token', orderLookupLimiter(), async (req, res) => {
    const token = String(req.params.token ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{24,64}$/.test(token)) {
      return res.status(400).json({ error: 'Token tracking tidak valid.' });
    }
    const order = await storeRepo.getOrderByAccessToken(token);
    if (!order) {
      return res.status(404).json({ error: 'Tautan tracking tidak ditemukan atau sudah tidak berlaku.' });
    }
    const [latest] = await storeRepo.getOrderProofs(order.code, 1);
    const pickupTotal = order.qty && order.qty > 0 ? order.qty : 1;
    const timeline = buildTrackingTimeline(order, latest?.status ?? null);

    // Jangan pernah bocorkan nomor WA, admin_note, brief, atau bukti bayar di tautan publik.
    res.set('Cache-Control', 'no-store');
    res.json({
      order: {
        code: order.code,
        service_label: order.service_label,
        category: order.category,
        customer_name: order.name,
        status: order.status,
        paid: order.paid,
        payment_status: order.payment_status,
        qty: order.qty,
        width_cm: order.width_cm,
        height_cm: order.height_cm,
        unit_label: order.unit_label,
        deadline_at: order.deadline_at,
        design_stage: order.workflow.design_stage,
        qc_status: order.qc.status,
        proof_status: latest?.status ?? null,
        pickup_handed: order.pickup?.handed ?? 0,
        pickup_total: pickupTotal,
        production_tasks: (order.production_tasks ?? []).map((t) => ({ label: t.label, done: t.done })),
        created_at: order.created_at,
        updated_at: order.updated_at,
      },
      timeline,
    });
  });

  // Track single order by code. Limiter hanya menghitung kegagalan supaya
  // tebakan kode pesanan berurutan berhenti tanpa mengganggu pelanggan sah.
  app.get('/api/orders/:code', orderLookupLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) {
      return res.status(400).json({ error: 'Format kode pesanan tidak valid (contoh: INT-011226001).' });
    }
    // Pelanggan hanya boleh melihat pesanannya sendiri (dibuktikan dengan nomor WA);
    // admin dengan token boleh melihat semua pesanan. Pesan error dibuat seragam
    // agar kode pesanan yang ada tidak bisa dibedakan dari kode yang tidak ada.
    const isAdmin = verifyAdminHeader(req).ok;
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    if (!isAdmin && !normalizeWA(claimedWa)) {
      return res.status(401).json({
        error: 'Masukkan nomor WhatsApp yang dipakai saat memesan untuk membuka pesanan ini.',
        needsWa: true,
      });
    }
    const order = await storeRepo.getOrderByCode(code);
    if (!order || (!isAdmin && !isOrderOwnedBy(order, claimedWa))) {
      return res.status(404).json({
        error: 'Pesanan tidak ditemukan. Pastikan kode dan nomor WhatsApp sesuai.',
      });
    }
    const [related, settings] = await Promise.all([
      storeRepo.getOrdersByWa(order.wa),
      storeRepo.getSettings(),
    ]);
    const history = related.some((o) => o.code === order.code) ? related : [order, ...related];
    const customer =
      (await storeRepo
        .upsertCustomer({ wa: order.wa, name: order.name })
        .catch(logger.swallow(null, { msg: 'get customer profile failed', fields: { orderCode: order.code } }))) ??
      buildCustomerProfile(history, { wa: order.wa, name: order.name });
    const env = getEnv();
    // Data pelanggan tidak boleh tersimpan di cache browser/proxy.
    res.set('Cache-Control', 'no-store');
    res.json({
      order,
      settings,
      customer,
      midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
    });
  });

  // Ruang kerja pesanan: ambil percakapan + jumlah pesan belum dibaca.
  app.get('/api/orders/:code/messages', orderLookupLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const isAdmin = verifyAdminHeader(req).ok;
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    if (!isAdmin && !normalizeWA(claimedWa)) {
      return res.status(401).json({ error: 'Masukkan nomor WhatsApp pemesan untuk membuka percakapan.', needsWa: true });
    }
    const existing = await storeRepo.getOrderByCode(code);
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    const [messages, unread] = await Promise.all([
      storeRepo.getOrderMessages(code),
      storeRepo.getOrderMessageUnread(code),
    ]);
    res.set('Cache-Control', 'no-store');
    res.json({ messages: messages.map(withOrderAttachmentUrl), unread });
  });

  // Kirim pesan baru ke ruang kerja pesanan (pelanggan atau studio).
  app.post('/api/orders/:code/messages', writeLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const isAdmin = verifyAdminHeader(req).ok;
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    const existing = await storeRepo.getOrderByCode(code);
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }

    const body = normalizeMessageBody(req.body?.body);
    const attachmentCode = String(req.body?.attachmentCode ?? '').trim();
    if (attachmentCode && !ATTACHMENT_CODE_PATTERN.test(attachmentCode)) {
      return res.status(400).json({ error: 'Kode lampiran tidak valid.' });
    }
    // Pesan boleh hanya berisi lampiran - body kosong hanya ditolak bila
    // tidak ada lampiran sama sekali. Batas panjang tetap berlaku bila teks diisi.
    const bodyError = attachmentCode
      ? body.length > MESSAGE_BODY_MAX
        ? `Pesan maksimal ${MESSAGE_BODY_MAX.toLocaleString('id-ID')} karakter.`
        : null
      : messageBodyError(body);
    if (bodyError) return res.status(400).json({ error: bodyError });

    // KEPEMILIKAN LAMPIRAN: pelanggan hanya boleh melampirkan berkas milik
    // nomor WhatsApp-nya sendiri; admin dipercaya untuk berkas apa pun.
    let attachment: { code: string; name: string; mime: string; size: number } | null = null;
    if (attachmentCode) {
      const upload = await storeRepo.getUploadByCode(attachmentCode);
      if (!upload) return res.status(404).json({ error: 'Berkas lampiran tidak ditemukan.' });
      if (
        !isAdmin &&
        normalizeWA(String(upload.owner_wa ?? '')) !== normalizeWA(String(claimedWa ?? ''))
      ) {
        return res.status(403).json({ error: 'Lampiran hanya boleh berkas milik nomor WhatsApp Anda.' });
      }
      attachment = {
        code: upload.code,
        name: upload.file_name,
        mime: upload.mime,
        size: upload.size,
      };
    }

    const sender = isAdmin ? 'studio' : 'customer';
    const message = await storeRepo.createOrderMessage({ orderCode: code, sender, body, attachment });
    if (!message.body && !message.attachment) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    }
    await storeRepo.syncOrderMessagesToChat({ wa: existing.wa }).catch(
      logger.swallow(0, { msg: 'syncOrderMessagesToChat failed (post order message)', fields: { code } }),
    );
    const messageText = message.body || (message.attachment ? `Lampiran: ${message.attachment.name}` : '');

    await storeRepo.addAudit(
      isAdmin ? 'admin' : 'pelanggan',
      isAdmin ? 'MESSAGE_STUDIO' : 'MESSAGE_CUSTOMER',
      code,
      messageSnippet(messageText, 140),
    );

    const env = getEnv();
    if (env.waConfigured) {
      const snippet = messageSnippet(messageText, 260);
      if (sender === 'customer' && env.adminWaNumber && env.adminWaNumber !== existing.wa) {
        const adminMsg = `Pesan baru untuk ${code}\n${existing.name} (+${existing.wa})\n"${snippet}"\n\nBalas di panel admin: ${env.siteUrl}/admin/pesanan`;
        const wa = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
        await storeRepo.enqueueWaOutbox(
          env.adminWaNumber,
          adminMsg,
          `msg-admin-${code}-${message.id}`,
          wa.ok,
          wa.error,
        );
      }
      if (sender === 'studio') {
        const customerMsg = `Halo ${existing.name}, ada pesan baru dari studio untuk pesanan ${code}:\n\n"${snippet}"\n\nLihat & balas: ${env.siteUrl}/lacak/${code}`;
        const wa = await sendWhatsAppMessage(existing.wa, customerMsg);
        await storeRepo.enqueueWaOutbox(
          existing.wa,
          customerMsg,
          `msg-customer-${code}-${message.id}`,
          wa.ok,
          wa.error,
        );
      }
    }

    if (sender === 'customer') {
      await notifyAdmins({
        title: `Pesan baru dari ${existing.name}`,
        body: `${code} • "${messageSnippet(messageText, 140)}"`,
        url: '/admin/pesanan',
        tag: `chat-${code}`,
        data: { kind: 'customer-message', orderCode: code },
      });
    } else {
      await notifyCustomer(existing.wa, {
        title: `Studio membalas pesanan ${code}`,
        body: messageSnippet(messageText, 160),
        url: `/lacak/${code}`,
        tag: `chat-${code}`,
        data: { kind: 'studio-message', orderCode: code },
      });
    }

    res.status(201).json({ message: withOrderAttachmentUrl(message) });
  });

  // Tandai pesan dari lawan bicara sebagai sudah dibaca.
  app.patch('/api/orders/:code/messages/read', writeLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const isAdmin = verifyAdminHeader(req).ok;
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    const existing = await storeRepo.getOrderByCode(code);
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    const updated = await storeRepo.markOrderMessagesRead(code, isAdmin ? 'studio' : 'customer');
    res.json({ ok: true, updated });
  });

  // Persetujuan desain: pelanggan (dan studio) melihat seluruh versi proof.
  app.get('/api/orders/:code/proofs', orderLookupLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const isAdmin = verifyAdminHeader(req).ok;
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    if (!isAdmin && !normalizeWA(claimedWa)) {
      return res.status(401).json({ error: 'Masukkan nomor WhatsApp pemesan untuk membuka proof desain.', needsWa: true });
    }
    const existing = await storeRepo.getOrderByCode(code);
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    const proofs = await storeRepo.getOrderProofs(code);
    res.set('Cache-Control', 'no-store');
    res.json({ proofs, latest: latestProof(proofs) });
  });

  // Studio mengirim versi proof baru untuk ditinjau pelanggan.
  app.post('/api/orders/:code/proofs', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['design:final_check', 'order:review']);
    if (!auth) return;
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });

    const fileLink = normalizeProofLink(req.body?.fileLink);
    const linkError = proofLinkError(fileLink);
    if (linkError) return res.status(400).json({ error: linkError });
    const note = normalizeProofNote(req.body?.note);
    const noteError = proofNoteError(note);
    if (noteError) return res.status(400).json({ error: noteError });
    const configuredQuota = await configRepo
      .resolveValue('design.default_revision_quota')
      .then((r) => Number(r.value))
      .catch(() => 3);
    const defaultQuota = Number.isFinite(configuredQuota) && configuredQuota >= 0 ? Math.min(20, Math.floor(configuredQuota)) : 3;
    const rawQuota = req.body?.revisionQuota;
    const revisionQuota =
      rawQuota !== undefined && rawQuota !== null && rawQuota !== ''
        ? Math.max(0, Math.min(20, Math.floor(Number(rawQuota))))
        : defaultQuota;

    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (existing.status === 'selesai' || existing.status === 'batal') {
      return res.status(409).json({ error: 'Pesanan sudah selesai atau dibatalkan, proof baru tidak diperlukan.' });
    }
    const proofs = await storeRepo.getOrderProofs(code);
    if (latestProof(proofs)?.status === 'menunggu') {
      return res.status(409).json({ error: 'Versi proof terakhir masih menunggu keputusan pelanggan.' });
    }

    const proof = await storeRepo.createOrderProof({
      orderCode: code,
      fileLink,
      note,
      revisionQuota: Number.isFinite(revisionQuota) ? revisionQuota : 3,
    });
    const approvalUrl = proof.approval_token ? `/acc/${proof.approval_token}` : undefined;
    await storeRepo.addAudit(
      auth.actor,
      'PROOF_PUBLISHED',
      code,
      `Proof v${proof.version} dikirim: ${fileLink}`,
    );

    const env = getEnv();
    if (env.waConfigured) {
      const waMsg = formatProofPublishedWhatsApp({
        code,
        name: existing.name,
        version: proof.version,
        link: proof.file_link,
        note: proof.note,
        siteUrl: env.siteUrl,
      });
      const wa = await sendWhatsAppMessage(existing.wa, waMsg);
      await storeRepo.enqueueWaOutbox(
        existing.wa,
        waMsg,
        `proof-published-${code}-${proof.version}`,
        wa.ok,
        wa.error,
      );
    }

    await notifyCustomer(existing.wa, {
      title: `Proof desain v${proof.version} siap`,
      body: `Pesanan ${code}: tinjau dan setujui desain sebelum produksi.`,
      url: approvalUrl || `/lacak/${code}`,
      tag: `proof-${code}`,
      data: { kind: 'proof-published', orderCode: code, proofId: proof.id },
    });

    res.status(201).json({ proof, proofs: [...proofs, proof], approvalUrl });
  });

  // Gerbang ACC Publik bertoken: lihat preview mockup, kuota revisi, dan status terkunci.
  app.get('/api/acc/:token', orderLookupLimiter(), async (req, res) => {
    const token = String(req.params.token ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{24,64}$/.test(token)) {
      return res.status(400).json({ error: 'Token ACC tidak valid.' });
    }
    const proof = await storeRepo.getOrderProofByApprovalToken(token);
    if (!proof) {
      return res.status(404).json({ error: 'Tautan ACC tidak ditemukan atau sudah tidak berlaku.' });
    }
    const [order, allProofs] = await Promise.all([
      storeRepo.getOrderByCode(proof.order_code),
      storeRepo.getOrderProofs(proof.order_code),
    ]);
    if (!order) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }
    const revisionQuota = proof.revision_quota ?? 3;
    const revisionUsed = allProofs.filter((p) => p.status === 'revisi').length;
    res.set('Cache-Control', 'no-store');
    res.json({
      approval: {
        order_code: order.code,
        service_label: order.service_label,
        customer_name: order.name,
        version: proof.version,
        mockup_url: proof.file_link,
        studio_note: proof.note,
        status: proof.status,
        customer_note: proof.feedback,
        locked_file_url: proof.locked_file_url ?? null,
        approved_at: proof.decided_at ?? null,
        created_at: proof.created_at,
        revision_quota: revisionQuota,
        revision_used: revisionUsed,
        revision_remaining: Math.max(0, revisionQuota - revisionUsed),
      },
    });
  });

  // Gerbang ACC Publik bertoken: setujui cetak (kunci file + siap cetak) atau ajukan revisi (cek kuota).
  app.post('/api/acc/:token/decision', writeLimiter(), async (req, res) => {
    const token = String(req.params.token ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{24,64}$/.test(token)) {
      return res.status(400).json({ error: 'Token ACC tidak valid.' });
    }
    const target = await storeRepo.getOrderProofByApprovalToken(token);
    if (!target) {
      return res.status(404).json({ error: 'Tautan ACC tidak ditemukan atau sudah tidak berlaku.' });
    }
    const existing = await storeRepo.getOrderByCode(target.order_code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (existing.status === 'batal') {
      return res.status(409).json({ error: 'Pesanan ini sudah dibatalkan.' });
    }
    if (target.status !== 'menunggu') {
      return res.status(409).json({ error: 'Proof ini sudah diputuskan dan terkunci.' });
    }

    const decision = String(req.body?.decision ?? '');
    if (decision !== 'approve' && decision !== 'revisi') {
      return res.status(400).json({ error: 'Pilih setuju cetak atau ajukan revisi.' });
    }
    const feedback = normalizeProofFeedback(req.body?.feedback);
    const allProofs = await storeRepo.getOrderProofs(target.order_code);
    const revisionQuota = target.revision_quota ?? 3;
    const revisionUsed = allProofs.filter((p) => p.status === 'revisi').length;

    if (decision === 'revisi') {
      const feedbackError = proofFeedbackError(feedback);
      if (feedbackError) return res.status(400).json({ error: feedbackError });
      if (revisionUsed >= revisionQuota) {
        return res.status(409).json({
          error: `Kuota revisi (${revisionQuota}x) sudah habis. Hubungi studio untuk tambahan revisi.`,
        });
      }
    }

    const proof = await storeRepo.decideOrderProof({
      orderCode: target.order_code,
      proofId: target.id,
      decision,
      feedback: decision === 'revisi' ? feedback : '',
    });
    if (!proof) {
      return res.status(409).json({ error: 'Proof sudah diputuskan. Muat ulang halaman.' });
    }

    // Saat disetujui, kunci tahap desain agar siap masuk antrean cetak.
    if (decision === 'approve' && existing.workflow.design_stage !== 'tidak_wajib') {
      const nowIso = new Date().toISOString();
      await storeRepo.updateOrder(target.order_code, {
        workflow: {
          ...existing.workflow,
          design_stage: 'siap',
          verified_at: nowIso,
          verified_by: 'pelanggan (ACC)',
          history: [
            ...(existing.workflow.history ?? []),
            {
              at: nowIso,
              actor: 'pelanggan (ACC)',
              from: existing.workflow.design_stage,
              to: 'siap' as const,
              note: `Proof v${proof.version} disetujui via gerbang ACC`,
            },
          ].slice(-40),
          updated_at: nowIso,
        },
      });
    }

    await storeRepo.addAudit(
      'pelanggan (ACC)',
      decision === 'approve' ? 'PROOF_APPROVED_TOKEN' : 'PROOF_REVISION_TOKEN',
      target.order_code,
      decision === 'approve'
        ? `Proof v${proof.version} disetujui & file dikunci`
        : `Proof v${proof.version} revisi (${revisionUsed + 1}/${revisionQuota}): ${feedback.slice(0, 240)}`,
    );

    const nextRevisionUsed = decision === 'revisi' ? revisionUsed + 1 : revisionUsed;
    res.json({
      approval: {
        order_code: existing.code,
        service_label: existing.service_label,
        customer_name: existing.name,
        version: proof.version,
        mockup_url: proof.file_link,
        studio_note: proof.note,
        status: proof.status,
        customer_note: proof.feedback,
        locked_file_url: proof.locked_file_url ?? null,
        approved_at: proof.decided_at ?? null,
        created_at: proof.created_at,
        revision_quota: revisionQuota,
        revision_used: nextRevisionUsed,
        revision_remaining: Math.max(0, revisionQuota - nextRevisionUsed),
      },
    });
  });

  // Pelanggan menyetujui proof atau meminta revisi dengan catatan.
  app.post('/api/orders/:code/proofs/:proofId/decision', writeLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    if (verifyAdminHeader(req).ok) {
      return res.status(403).json({ error: 'Keputusan proof hanya dapat dilakukan oleh pelanggan pemesan.' });
    }
    // Identitas pelanggan: sesi bertanda tangan lebih dulu, lalu jalur lama.
    const claimedWa = resolveCustomerCaller(req).wa;
    const existing = await storeRepo.getOrderByCode(code);
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
    if (!existing || !isOwner) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    if (existing.status === 'batal') {
      return res.status(409).json({ error: 'Pesanan ini sudah dibatalkan.' });
    }

    const decision = String(req.body?.decision ?? '');
    if (decision !== 'approve' && decision !== 'revisi') {
      return res.status(400).json({ error: 'Pilih setujui atau minta revisi.' });
    }
    const feedback = normalizeProofFeedback(req.body?.feedback);
    if (decision === 'revisi') {
      const feedbackError = proofFeedbackError(feedback);
      if (feedbackError) return res.status(400).json({ error: feedbackError });
    }

    const proofs = await storeRepo.getOrderProofs(code);
    const target = proofs.find((proof) => proof.id === String(req.params.proofId ?? ''));
    if (!target) return res.status(404).json({ error: 'Proof desain tidak ditemukan.' });
    if (target.status !== 'menunggu') {
      return res.status(409).json({ error: 'Proof ini sudah diputuskan. Tunggu versi proof berikutnya dari studio.' });
    }

    const proof = await storeRepo.decideOrderProof({
      orderCode: code,
      proofId: target.id,
      decision,
      feedback: decision === 'revisi' ? feedback : '',
    });
    if (!proof) {
      return res.status(409).json({ error: 'Proof sudah diputuskan. Muat ulang halaman untuk melihat status terbaru.' });
    }

    await storeRepo.addAudit(
      'pelanggan',
      decision === 'approve' ? 'PROOF_APPROVED' : 'PROOF_REVISION',
      code,
      decision === 'approve'
        ? `Proof v${proof.version} disetujui`
        : `Proof v${proof.version}: ${feedback.slice(0, 300)}`,
    );

    const env = getEnv();
    if (env.waConfigured && env.adminWaNumber) {
      const waMsg = formatProofDecisionWhatsApp({
        code,
        name: existing.name,
        version: proof.version,
        decision,
        feedback,
        siteUrl: env.siteUrl,
      });
      const wa = await sendWhatsAppMessage(env.adminWaNumber, waMsg);
      await storeRepo.enqueueWaOutbox(
        env.adminWaNumber,
        waMsg,
        `proof-decision-${code}-${proof.version}-${decision}`,
        wa.ok,
        wa.error,
      );
    }

    await notifyAdmins({
      title:
        decision === 'approve'
          ? `Proof v${proof.version} disetujui`
          : `Revisi diminta untuk ${code}`,
      body:
        decision === 'approve'
          ? `${existing.name} menyetujui proof. Pesanan siap lanjut produksi.`
          : `${existing.name}: "${feedback.slice(0, 140)}"`,
      url: '/admin/pesanan',
      tag: `proof-decision-${code}`,
      data: { kind: 'proof-decision', orderCode: code, decision },
    });

    res.json({ proof, latest: proof });
  });

  // Submit manual payment proof
  app.post('/api/orders/:code/payment-proof', writeLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const note = String(req.body?.note ?? '').trim().slice(0, 500);
    if (note.length < 4) {
      return res.status(400).json({ error: 'Tulis nama pengirim atau nomor referensi transfer.' });
    }
    const existing = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, resolveCustomerCaller(req).wa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    if (existing.paid) return res.status(409).json({ error: 'Pesanan ini sudah lunas.' });
    if (existing.payment_status === 'pending_review') {
      return res.status(409).json({ error: 'Bukti pembayaran pesanan ini sedang menunggu pemeriksaan admin.' });
    }
    const order = await storeRepo.saveManualPaymentProof(code, note);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(isAdmin ? 'admin' : 'pelanggan', 'PAYMENT_PROOF_SUBMITTED', code, note);
    if (!isAdmin) {
      await notifyAdmins({
        title: `Bukti bayar masuk ${code}`,
        body: `${order.name} mengirim bukti transfer. Cek dan verifikasi pembayaran.`,
        url: '/admin/pembayaran',
        tag: `payment-${code}`,
        data: { kind: 'payment-proof', orderCode: code },
      });
    }
    res.json({ order });
  });

  // Ajukan pembatalan pesanan (butuh bukti nomor WA pemilik pesanan).
  app.post('/api/orders/:code/cancel-request', writeLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.params.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const reason = normalizeCancelReason(req.body?.reason);
    const reasonError = cancelReasonError(reason);
    if (reasonError) return res.status(400).json({ error: reasonError });

    const existing = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, resolveCustomerCaller(req).wa));
    if (!existing || (!isAdmin && !isOwner)) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    const blocker = cancelRequestBlocker(existing);
    if (blocker) return res.status(409).json({ error: blocker });

    const order = await storeRepo.saveCancelRequest(code, reason);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(
      isAdmin ? 'admin' : 'pelanggan',
      'CANCEL_REQUESTED',
      code,
      reason,
    );

    if (!isAdmin) {
      await notifyAdmins({
        title: `Permintaan batal ${code}`,
        body: `${order.name}: "${reason.slice(0, 140)}"`,
        url: '/admin/pesanan',
        tag: `cancel-${code}`,
        data: { kind: 'cancel-request', orderCode: code },
      });
    }

    const env = getEnv();
    if (env.waConfigured && env.adminWaNumber) {
      const adminMsg = `Permintaan pembatalan ${code}\n${order.name} (+${order.wa})\n${order.service_label}\nAlasan: ${reason}\n\nTinjau di panel admin: ${env.siteUrl}/admin/pesanan`;
      const wa = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
      await storeRepo.enqueueWaOutbox(
        env.adminWaNumber,
        adminMsg,
        `cancel-${code}-${Date.now()}`,
        wa.ok,
        wa.error,
      );
    }

    res.json({ order });
  });
}
