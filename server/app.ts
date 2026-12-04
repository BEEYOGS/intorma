import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { getEnv } from './env';
import { storeRepo } from './store';
import { logger, newRequestId } from './logger';
import {
  formatStudioWhatsAppOrderCreated,
  formatStudioWhatsAppStatusUpdate,
  orderCodeFromMidtransId,
  trustedUploadOrigin,
  matchesMidtransInvoice,
  type GatewayPaymentMethod,
} from '../src/lib/gateway-config';
import {
  createMidtransCharge,
  getMidtransStatus,
  qrDataUrlFromString,
  isMidtransSettled,
  verifyMidtransSignature,
} from './gateways/midtrans';
import {
  lookupWhatsAppStatus,
  sendWhatsAppMessage,
  verifyMetaSignature,
  verifyWebhookSecret,
} from './gateways/whatsapp';
import {
  createUploadToken,
  extractDriveFileId,
  getDriveFileMeta,
  initDriveResumableUpload,
  streamDriveFile,
  verifyUploadToken,
} from './gateways/drive';
import { calculatePromoDiscount, calculateQuote } from '../src/lib/pricing';
import { isValidCode, normalizeCode, normalizeWA } from '../src/lib/format';
import { asStatus, canTransition } from '../src/lib/status';
import { buildCustomerSummaries } from '../src/lib/analytics';
import {
  buildCustomerProfile,
  isOrderOwnedBy,
  parseCustomerQuery,
  toCustomerOrderMatch,
} from '../src/lib/customer';
import type { Order, Service } from '../src/lib/types';

function signAdminToken(actor: string): string {
  const env = getEnv();
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(8).toString('hex');
  const actorB64 = Buffer.from(actor).toString('base64url');
  const payload = `${actorB64}.${expiresAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyAdminHeader(req: express.Request): { ok: boolean; actor: string } {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return { ok: false, actor: 'admin' };
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 4) return { ok: false, actor: 'admin' };
  const [actorB64, expStr, nonce, sig] = parts;
  const expiresAt = Number(expStr);
  if (!actorB64 || !Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return { ok: false, actor: 'admin' };
  }
  const env = getEnv();
  const payload = `${actorB64}.${expStr}.${nonce}`;
  const expected = crypto.createHmac('sha256', env.adminSecret).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, actor: 'admin' };
  }
  try {
    return { ok: true, actor: Buffer.from(actorB64, 'base64url').toString('utf8') || 'admin' };
  } catch {
    return { ok: true, actor: 'admin' };
  }
}

/**
 * Rate limiter presets.
 * - `authLimiter` untuk endpoint login/auth: ketat untuk mitigasi brute force.
 * - `writeLimiter` untuk endpoint customer-facing yang membuat record: sedang.
 * - `webhookLimiter` longgar untuk webhook Midtrans/WA: longgar agar tidak drop event.
 */
function authLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' },
  });
}
function writeLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Permohonan terlalu sering. Harap tunggu sebentar.' },
  });
}
function webhookLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 240,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'Rate limit exceeded' },
  });
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (helmet). KontenPreview & storefront masih di domain yang sama,
  // dan tidak memuat iframe pihak ketiga, jadi default CSP sudah cukup.
  app.use(
    helmet({
      contentSecurityPolicy: false, // SPA di-serve statis; CSP diurus oleh Vercel/Netlify headers
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

  // Request logger + ID correlation
  app.use((req, res, next) => {
    const id = newRequestId();
    (req as express.Request & { id?: string }).id = id;
    res.setHeader('x-request-id', id);
    const started = Date.now();
    res.on('finish', () => {
      logger.info('http', {
        reqId: id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
      });
    });
    next();
  });

  // API root
  app.get('/api', (_req, res) => {
    res.json({ ok: true, name: 'in.torma api', status: 'ready' });
  });

  // Health probe
  app.get('/api/health', async (_req, res) => {
    const env = getEnv();
    const db = await storeRepo.checkHealth();
    res.status(db.ok ? 200 : 503).json({
      ok: db.ok,
      db: db.driver,
      latencyMs: db.latencyMs,
      gateways: {
        midtrans: env.midtrans.enabled,
        midtransEnv: env.midtrans.environment,
        wa: env.waConfigured,
        waProvider: env.waProvider,
        drive: env.driveEnabled,
      },
      time: new Date().toISOString(),
    });
  });

  // Public bootstrap data (privacy-safe)
  app.get('/api/bootstrap', async (_req, res) => {
    const env = getEnv();
    const [activeServices, settings, approvedReviews, orders] = await Promise.all([
      storeRepo.getServices(false),
      storeRepo.getSettings(),
      storeRepo.getReviews(true),
      storeRepo.getOrders(),
    ]);

    const publicActivity = orders
      .filter((o) => o.status !== 'batal')
      .slice(0, 6)
      .map((o) => ({
        id: o.id,
        service: o.service_label,
        status: o.status,
        created_at: o.created_at,
      }));

    res.json({
      services: activeServices,
      settings,
      reviews: approvedReviews,
      activity: publicActivity,
      gateways: {
        midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
        midtransEnvironment: env.midtrans.environment,
        driveEnabled: env.driveEnabled,
        waProvider: env.waProvider,
        waConfigured: env.waConfigured,
        siteUrl: env.siteUrl,
        vapidPublicKey: env.vapidPublicKey,
      },
    });
  });

  // Validate promo code
  app.post('/api/promo/validate', writeLimiter(), async (req, res) => {
    const { code, subtotal } = req.body ?? {};
    const normalized = String(code ?? '').trim().toUpperCase();
    if (!normalized) {
      return res.status(400).json({ valid: false, error: 'Masukkan kode promo.' });
    }
    const promo = await storeRepo.findPromoByCode(normalized);
    const result = calculatePromoDiscount(promo, Number(subtotal ?? 0));
    if (result.error) {
      return res.status(400).json({ valid: false, error: result.error });
    }
    res.json({
      valid: true,
      promo: {
        code: promo!.code,
        description: promo!.description,
        type: promo!.type,
        value: promo!.value,
      },
      discount: result.discount,
    });
  });

  // Create new order
  app.post('/api/orders', writeLimiter(), async (req, res) => {
    const body = req.body ?? {};
    const services = await storeRepo.getServices(false);
    const service = services.find((s) => s.id === body.serviceId && s.active);
    if (!service) {
      return res.status(400).json({ error: 'Layanan tidak ditemukan atau sedang nonaktif.' });
    }

    const name = String(body.name ?? '').trim();
    const wa = normalizeWA(String(body.wa ?? ''));
    const brief = String(body.brief ?? '').trim();
    const fileLink = String(body.fileLink ?? '').trim();
    const fileName = String(body.fileName ?? '').trim();
    const promoInput = String(body.promoCode ?? '').trim().toUpperCase();
    const deadlineAt = body.deadlineAt ? String(body.deadlineAt) : null;

    if (name.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    }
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
    let snapshot = null;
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

    res.status(201).json({ order: newOrder });
  });

  // Track single order by code
  app.get('/api/orders/:code', async (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!isValidCode(code)) {
      return res.status(400).json({ error: 'Format kode pesanan tidak valid (contoh: INT-011226001).' });
    }
 // Pelanggan hanya boleh melihat pesanannya sendiri (dibuktikan dengan nomor WA);
 // admin dengan token boleh melihat semua pesanan.
 const isAdmin = verifyAdminHeader(req).ok;
 const claimedWa = String(req.get('x-customer-wa') ?? '');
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
 .catch(logger.swallow(null, { msg: 'get customer profile failed', fields: { orderCode: order.code } }))) ?? buildCustomerProfile(history, { wa: order.wa, name: order.name });
 const env = getEnv();
 res.json({
 order,
 settings,
 customer,
 midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
 });
  });

  // Submit manual payment proof
  app.post('/api/orders/:code/payment-proof', writeLimiter(), async (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const note = String(req.body?.note ?? '').trim().slice(0, 500);
    if (note.length < 4) {
      return res.status(400).json({ error: 'Tulis nama pengirim atau nomor referensi transfer.' });
    }
    const existing = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    const isOwner = Boolean(existing && isOrderOwnedBy(existing, String(req.get('x-customer-wa') ?? '')));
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
    res.json({ order });
  });

  // Midtrans Payment Charge (QRIS / Virtual Account)
  app.post('/api/payment/charge', writeLimiter(), async (req, res) => {
    const env = getEnv();
    if (!env.midtrans.enabled) {
      return res.status(503).json({ error: 'Payment gateway Midtrans belum diaktifkan.' });
    }
    const code = normalizeCode(String(req.body?.code ?? ''));
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const method = String(req.body?.method ?? 'qris') as GatewayPaymentMethod;
    const order = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    if (!order || (!isAdmin && !isOrderOwnedBy(order, String(req.get('x-customer-wa') ?? '')))) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    if (order.paid) return res.status(400).json({ error: 'Pesanan ini sudah lunas.' });
    if (!order.price || order.price < 1000) {
      return res.status(400).json({ error: 'Nominal pesanan belum ditetapkan admin.' });
    }

    try {
      // Pakai ulang tagihan pending yang belum kedaluwarsa (misal setelah reload halaman).
      const pending = await storeRepo.getPendingMidtransCharge(order);
      const reusable =
        pending &&
        pending.method === method &&
        pending.amount === order.price &&
        pending.expires_at &&
        Date.parse(pending.expires_at) > Date.now() + 60_000 &&
        (method === 'qris' ? pending.qr_string : pending.va_number);
      if (pending && reusable) {
        return res.json({
          method,
          transactionId: pending.order_id_used,
          orderIdUsed: pending.order_id_used,
          status: 'pending',
          expiresAt: pending.expires_at,
          qrString: pending.qr_string,
          qrDataUrl: pending.qr_string ? await qrDataUrlFromString(pending.qr_string) : undefined,
          vaNumber: pending.va_number,
          bank: pending.bank,
        });
      }

      // Nonce unik per tagihan baru: Midtrans menolak order_id yang sama (duplicate order ID).
      const charge = await createMidtransCharge(
        { code: order.code, price: order.price, name: order.name, wa: order.wa },
        method,
        Date.now(),
      );
      await storeRepo.saveMidtransCharge(order.id, {
        order_code: order.code,
        provider: 'midtrans',
        method: charge.method,
        amount: order.price,
        status: 'pending',
        order_id_used: charge.orderIdUsed,
        expires_at: charge.expiresAt,
        qr_string: charge.qrString,
        va_number: charge.vaNumber,
        bank: charge.bank,
      });
      await storeRepo.addAudit('pelanggan', 'MIDTRANS_CHARGE_CREATED', order.code, `${charge.method} · ${charge.orderIdUsed}`);
      res.json(charge);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal membuat tagihan Midtrans.',
      });
    }
  });

  // Midtrans Payment Status Polling
  app.get('/api/payment/status', async (req, res) => {
    const code = normalizeCode(String(req.query.code ?? ''));
    if (!isValidCode(code)) {
      return res.status(400).json({ ok: false, error: 'Kode pesanan tidak valid.' });
    }
    const order = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    if (!order || (!isAdmin && !isOrderOwnedBy(order, String(req.get('x-customer-wa') ?? '')))) {
      return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    if (order.paid) return res.json({ ok: true, paid: true, status: order.status });

    const pending = await storeRepo.getPendingMidtransCharge(order);
    if (!pending?.order_id_used) {
      return res.json({ ok: true, paid: false, pending: false, status: order.status });
    }

    const status = await getMidtransStatus(pending.order_id_used).catch(
      logger.swallow(null, { msg: 'midtrans status check failed (reusable charge)', fields: { txId: pending.order_id_used } }),
    );
    const amountMatches = Boolean(status && matchesMidtransInvoice({
      receivedOrderId: pending.order_id_used,
      expectedOrderId: pending.order_id_used,
      notificationAmount: pending.amount,
      transactionAmount: status.grossAmount,
      invoiceAmount: pending.amount,
      orderAmount: order.price,
    }));
    if (status && amountMatches && isMidtransSettled(status.transactionStatus)) {
      const updated = await storeRepo.settleMidtransOrder(order.code, pending.order_id_used);
      if (!updated) return res.status(409).json({ ok: false, error: 'Invoice tidak lagi cocok dengan pesanan.' });
      await storeRepo.addAudit('midtrans', 'PAYMENT_SETTLED', order.code, pending.order_id_used);
      return res.json({ ok: true, paid: true, status: updated.status });
    }

    res.json({
      ok: true,
      paid: false,
      pending: true,
      method: pending.method,
      expiresAt: pending.expires_at,
      transactionStatus: status?.transactionStatus ?? 'pending',
    });
  });

  // Midtrans Webhook
  app.post('/api/payment/webhook', webhookLimiter(), async (req, res) => {
    const env = getEnv();
    if (!env.midtrans.enabled) return res.status(503).json({ ok: false });
    const body = req.body ?? {};
    const orderId = String(body.order_id ?? '');
    const statusCode = String(body.status_code ?? '');
    const grossAmount = String(body.gross_amount ?? '');
    const signature = String(body.signature_key ?? '');

    if (!orderId || !statusCode || !grossAmount || !signature) {
      return res.status(400).json({ ok: false, error: 'Payload tidak lengkap.' });
    }
    if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signature)) {
      return res.status(403).json({ ok: false, error: 'Signature tidak cocok.' });
    }
    if (!/^INT-\d{9,12}(?:-P[A-Z0-9-]+)?$/i.test(orderId)) {
      return res.status(400).json({ ok: false, error: 'ID transaksi tidak valid.' });
    }

    const fresh = await getMidtransStatus(orderId).catch(
      logger.swallow(null, { msg: 'midtrans status check failed (webhook)', fields: { txId: orderId } }),
    );
    if (!fresh) return res.status(503).json({ ok: false, error: 'Status transaksi belum dapat diverifikasi.' });
    const txStatus = fresh.transactionStatus;
    const orderCode = orderCodeFromMidtransId(orderId);
    if (!isValidCode(orderCode)) return res.status(400).json({ ok: false, error: 'Referensi transaksi tidak valid.' });
    const order = await storeRepo.getOrderByCode(orderCode);
    const pending = order ? await storeRepo.getPendingMidtransCharge(order) : null;
    const expectedAmount = Number(grossAmount);
    const freshAmount = Number(fresh.grossAmount);
    const invoiceMatches = Boolean(order && pending && matchesMidtransInvoice({
      receivedOrderId: orderId,
      expectedOrderId: pending.order_id_used,
      notificationAmount: expectedAmount,
      transactionAmount: freshAmount,
      invoiceAmount: pending.amount,
      orderAmount: order.price,
    }));
    if (isMidtransSettled(txStatus) && invoiceMatches) {
      const updated = await storeRepo.settleMidtransOrder(orderCode, orderId);
      if (updated) await storeRepo.addAudit('midtrans', 'WEBHOOK_SETTLED', orderCode, orderId);
    }
    res.json({ ok: true, code: orderCode, transactionStatus: txStatus });
  });

  // Google Drive Direct Upload Session & Endpoints
  app.get('/api/upload/session', (_req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum aktif di server.', drive: false });
    }
    const sessionId = crypto.randomBytes(8).toString('hex');
    const token = createUploadToken(sessionId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ token, drive: true });
  });

  app.post('/api/drive/init-upload', async (req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum dikonfigurasi.', drive: false });
    }
    const tokenData = verifyUploadToken(req.headers['x-upload-token'] as string | undefined);
    if (!tokenData) {
      return res.status(401).json({ error: 'Token sesi upload kedaluwarsa.' });
    }
    const fileName = String(req.body?.fileName ?? '').trim().slice(0, 200);
    const mimeType = String(req.body?.mimeType ?? 'application/octet-stream').trim();
    const fileSize = Number(req.body?.fileSize ?? 0);
    if (!fileName || !Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 200 * 1024 * 1024) {
      return res.status(400).json({ error: 'Nama atau ukuran file tidak valid (maks 200 MB).' });
    }
    try {
      const origin = trustedUploadOrigin(req.headers.origin, env.siteUrl, env.isProduction);
      const session = await initDriveResumableUpload({
        name: fileName,
        mime: mimeType,
        size: Math.floor(fileSize),
        origin,
      });
      res.json({ uploadUrl: session.uploadUrl, formattedFileName: session.name });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal menyiapkan sesi Google Drive.',
      });
    }
  });

  app.post('/api/drive/finalize-upload', async (req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum dikonfigurasi.' });
    }
    const tokenData = verifyUploadToken(req.headers['x-upload-token'] as string | undefined);
    if (!tokenData) {
      return res.status(401).json({ error: 'Token sesi upload kedaluwarsa.' });
    }
    const driveFileId = String(req.body?.driveFileId ?? '').trim();
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(driveFileId)) {
      return res.status(400).json({ error: 'ID file Google Drive tidak valid.' });
    }
    try {
      const meta = await getDriveFileMeta(driveFileId);
      const code = `u${tokenData.sessionId.slice(0, 6)}${Date.now().toString(36)}`;
      const saved = await storeRepo.recordUpload({
        code,
        file_name: meta.name,
        mime: meta.mimeType,
        size: meta.size,
        drive_file_id: meta.id,
        drive_web_link: meta.webViewLink,
      });
      res.json({
        id: saved.id,
        code: saved.code,
        url: meta.webViewLink || `/api/upload/${saved.code}`,
        proxyUrl: `/api/upload/${saved.code}`,
        name: saved.file_name,
        size: saved.size,
        mime: saved.mime,
        storage: 'drive',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal memverifikasi file di Google Drive.',
      });
    }
  });

  app.get('/api/upload/:code', async (req, res) => {
    const upload = await storeRepo.getUploadByCode(req.params.code);
    if (!upload || !upload.drive_file_id) {
      return res.status(404).send('File tidak ditemukan.');
    }
    try {
      const upstream = await streamDriveFile(upload.drive_file_id, req.headers.range);
      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || upload.mime);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${upload.file_name.replace(/["\\]/g, '_')}"`,
      );
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).send('Gagal mengambil file dari Google Drive.');
    }
  });

  // WhatsApp Webhook (Fonnte / Meta Cloud / OpenWA)
  const handleWaWebhookGet = (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const mode = String(req.query['hub.mode'] ?? '');
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');
    if (mode === 'subscribe' && env.metaWaVerifyToken && token === env.metaWaVerifyToken) {
      return res.status(200).send(challenge);
    }
    res.status(403).json({ ok: false });
  };

  const handleWaWebhookPost = async (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const body = req.body ?? {};
    const rawBody = (req as express.Request & { rawBody?: string }).rawBody ?? JSON.stringify(body);
    const isCloud = Boolean(body && body.object === 'whatsapp_business_account');

    if (isCloud) {
      const sig = String(req.headers['x-hub-signature-256'] ?? '');
      if (!verifyMetaSignature(rawBody, sig)) {
        return res.status(401).json({ ok: false });
      }
    } else {
      const pathSecret = String(req.params.secret ?? '');
      const headerSecret = String(req.headers['x-webhook-secret'] ?? '');
      if (
        !verifyWebhookSecret(pathSecret, env.waWebhookSecret) &&
        !verifyWebhookSecret(headerSecret, env.waWebhookSecret)
      ) {
        return res.status(401).json({ ok: false });
      }
    }

    const sender = String(
      body.sender ?? body?.data?.from ?? body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from ?? '',
    );
    const text = String(
      body.message ??
        body?.data?.body ??
        body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body ??
        '',
    ).trim();

    const codeMatch = /\b(INT-\d{9,12})\b/i.exec(text);
    if (sender && codeMatch) {
      const order = await storeRepo.getOrderByCode(codeMatch[1]);
      if (order) {
        const reply = formatStudioWhatsAppStatusUpdate({
          code: order.code,
          name: order.name,
          status: order.status,
          price: order.price,
          paid: order.paid,
          note: order.admin_note,
          trackUrl: `${env.siteUrl}/lacak/${order.code}`,
        });
        await sendWhatsAppMessage(sender, reply);
      }
    }

    res.json({ ok: true });
  };

  app.get('/api/wa/webhook', handleWaWebhookGet);
  app.get('/api/wa/webhook/:secret', handleWaWebhookGet);
  app.post('/api/wa/webhook', webhookLimiter(), handleWaWebhookPost);
  app.post('/api/wa/webhook/:secret', webhookLimiter(), handleWaWebhookPost);

  // Scheduled Reminders Cron (/api/cron/reminders)
  const handleCronReminders = async (req: express.Request, res: express.Response) => {
    const env = getEnv();
    const auth = String(req.headers.authorization ?? '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const isLocal = req.hostname === 'localhost' || req.hostname === '127.0.0.1';
    if (!(env.allowLocalCron && isLocal)) {
      if (!env.cronSecret || !verifyWebhookSecret(token, env.cronSecret)) {
        return res.status(401).json({ ok: false, error: 'Unauthorized cron trigger.' });
      }
    }

    const settings = await storeRepo.getSettings();
    const orders = await storeRepo.getOrders();
    let reminded = 0;

    if (settings.reminderEnabled && env.waConfigured) {
      const soonCutoff = Date.now() + 48 * 60 * 60 * 1000;
      const candidates = orders
        .filter(
          (o) =>
            o.status !== 'selesai' &&
            o.status !== 'batal' &&
            ((o.deadline_at && new Date(o.deadline_at).getTime() <= soonCutoff) ||
              (o.price != null && !o.paid)),
        )
        .slice(0, 20);

      for (const order of candidates) {
        const msg = formatStudioWhatsAppStatusUpdate({
          code: order.code,
          name: order.name,
          status: order.status,
          price: order.price,
          paid: order.paid,
          trackUrl: `${env.siteUrl}/lacak/${order.code}`,
        });
        const r = await sendWhatsAppMessage(order.wa, msg);
        await storeRepo.enqueueWaOutbox(
          order.wa,
          msg,
          `cron-${new Date().toISOString().slice(0, 10)}-${order.code}`,
          r.ok,
          r.error,
        );
        if (r.ok) reminded += 1;
      }
    }

    await storeRepo.addAudit('cron', 'CRON_REMINDERS', 'scheduler', `Diproses ${reminded} pengingat WA.`);
    res.json({ ok: true, reminded, waConfigured: env.waConfigured });
  };

  app.get('/api/cron/reminders', handleCronReminders);
  app.post('/api/cron/reminders', handleCronReminders);

  // Cari pesanan dari nomor WA (pelacakan tanpa kode). Nama tidak pernah membuka daftar pesanan.
 app.post('/api/customers/lookup', async (req, res) => {
 const raw = String(req.body?.query ?? '').trim();
 if (raw.length < 2) {
 return res.status(400).json({ error: 'Masukkan kode pesanan atau nomor WhatsApp.' });
 }
 const parsed = parseCustomerQuery(raw);
 if (parsed.kind !== 'wa') {
 return res.json({
 kind: parsed.kind === 'code' ? 'code' : 'none',
 query: raw,
 customer: null,
 matches: [],
 notice:
 parsed.kind === 'code'
 ? 'Masukkan kode pesanan lengkap (INT-DDMMYY001) untuk membuka pesanan.'
 : 'Untuk melihat pesanan, masukkan nomor WhatsApp yang dipakai saat memesan.',
 });
 }
 const orders = (await storeRepo.getOrdersByWa(parsed.wa).catch(
   logger.swallow<Order[]>([], { msg: 'getOrdersByWa failed', fields: { wa: parsed.wa } }),
 )).filter((o) =>
 isOrderOwnedBy(o, parsed.wa),
 );
 const customer = orders.length
 ? await storeRepo.upsertCustomer({ wa: parsed.wa, name: orders[0].name }).catch(
   logger.swallow(null, { msg: 'upsert customer failed (customers lookup)', fields: { wa: parsed.wa } }),
 )
 : null;
 res.json({
 kind: orders.length ? 'wa' : 'none',
 query: raw,
 customer,
 matches: orders.slice(0, 12).map(toCustomerOrderMatch),
 notice: orders.length ? undefined : 'Belum ada pesanan dengan nomor WhatsApp ini.',
 });
 });

 // Portal pelanggan: daftar pesanan berdasarkan nomor WA (wajib).
  app.post('/api/customer/auth', authLimiter(), async (req, res) => {
 const wa = normalizeWA(String(req.body?.wa ?? ''));
 const name = String(req.body?.name ?? '').trim();
 if (!wa) {
 return res.status(400).json({ error: 'Masukkan nomor WhatsApp yang dipakai saat memesan.' });
 }
 const orders = await storeRepo.getOrdersByWa(wa);
 const registered = await storeRepo.getCustomerProfile(wa).catch(
   logger.swallow(null, { msg: 'getCustomerProfile failed', fields: { wa } }),
 );
 const resolvedName = registered?.name || orders[0]?.name || name || 'Pelanggan in.torma';
 if (orders.length) {
 await storeRepo.upsertCustomer({ wa, name: resolvedName }).catch(
   logger.swallow(null, { msg: 'upsert customer failed (customer auth)', fields: { wa } }),
 );
 }
 res.json({
 customer: { name: resolvedName, wa },
 orders,
 notice: orders.length ? undefined : 'Belum ada pesanan tercatat untuk nomor ini.',
 });
 });

  // Submit customer review
  app.post('/api/reviews', writeLimiter(), async (req, res) => {
    const { orderCode, name, role, rating, comment } = req.body ?? {};
    const cleanComment = String(comment ?? '').trim();
    const cleanName = String(name ?? '').trim();
    const cleanRole = String(role ?? 'Pelanggan in.torma').trim() || 'Pelanggan in.torma';
    const score = Number(rating ?? 5);
    if (cleanName.length < 2 || cleanName.length > 80 || cleanComment.length < 8 || cleanComment.length > 1000) {
      return res.status(400).json({ error: 'Nama harus 2–80 karakter dan ulasan 8–1000 karakter.' });
    }
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return res.status(400).json({ error: 'Nilai ulasan harus bilangan bulat 1–5.' });
    }
    if (orderCode) {
      const code = normalizeCode(String(orderCode));
      if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
      const order = await storeRepo.getOrderByCode(code);
      const isAdmin = verifyAdminHeader(req).ok;
      if (!order || (!isAdmin && !isOrderOwnedBy(order, String(req.get('x-customer-wa') ?? '')))) {
        return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
      }
      if (order.status !== 'selesai') {
        return res.status(409).json({ error: 'Ulasan hanya dapat dikirim setelah pesanan selesai.' });
      }
    }
    const review = await storeRepo.createReview({
      orderCode: orderCode ? normalizeCode(String(orderCode)) : undefined,
      name: cleanName,
      role: cleanRole.slice(0, 80),
      rating: score,
      comment: cleanComment,
    });
    await storeRepo.addAudit('pelanggan', 'REVIEW_SUBMITTED', review.order_code || review.name, cleanComment);
    res.status(201).json({ review });
  });

  // Admin setup status check
  app.get('/api/admin/auth-status', async (_req, res) => {
    const status = await storeRepo.needsAdminSetup();
    res.json(status);
  });

  // One-time initial admin password setup (locked once claimed or ADMIN_PASSWORD is set)
  app.post('/api/admin/bootstrap', authLimiter(), async (req, res) => {
    const password = String(req.body?.password ?? '');
    const claimed = await storeRepo.claimInitialAdmin(password);
    if (!claimed.ok) {
      return res.status(409).json({ error: claimed.error || 'Setup awal admin sudah dikunci.' });
    }
    const token = signAdminToken(claimed.actor);
    await storeRepo.addAudit(claimed.actor, 'ADMIN_BOOTSTRAP', 'auth', 'Setup password admin awal');
    res.status(201).json({ token, actor: claimed.actor });
  });

  // Admin authentication
  app.post('/api/admin/login', authLimiter(), async (req, res) => {
    const password = String(req.body?.password ?? '');
    const verified = await storeRepo.verifyAdminPassword(password);
    if (!verified.ok) {
      return res.status(401).json({ error: 'Password admin tidak sesuai.' });
    }
    const token = signAdminToken(verified.actor);
    await storeRepo.addAudit(verified.actor, 'ADMIN_LOGIN', 'auth', 'Masuk konsol admin');
    res.json({ token, actor: verified.actor });
  });

  app.post('/api/admin/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // Admin Gateway & Env Diagnostics (non-secret status only)
  app.get('/api/admin/integrations', async (req, res) => {
    if (!verifyAdminHeader(req).ok) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const env = getEnv();
    const [dbHealth, waStatus] = await Promise.all([
      storeRepo.checkHealth(),
      lookupWhatsAppStatus(),
    ]);
    res.json({
      siteUrl: env.siteUrl,
      database: dbHealth,
      whatsapp: waStatus,
      midtrans: {
        enabled: env.midtrans.enabled,
        environment: env.midtrans.environment,
        keyEnvironment: env.midtrans.keyEnvironment,
        mismatch: env.midtrans.mismatch,
        clientKeyConfigured: env.midtransClientKeyConfigured,
      },
      drive: {
        enabled: env.driveEnabled,
        authMode: env.driveAuthMode,
        folderConfigured: Boolean(env.driveFolderId),
      },
      security: {
        cronConfigured: Boolean(env.cronSecret),
        vapidConfigured: env.vapidConfigured,
        adminPasswordEnabled: env.adminPasswordEnabled,
        waWebhookSecretConfigured: Boolean(env.waWebhookSecret),
      },
    });
  });

  // Admin dashboard state
  app.get('/api/admin/dashboard', async (req, res) => {
    if (!verifyAdminHeader(req).ok) {
      return res.status(401).json({ error: 'Sesi admin berakhir. Silakan masuk kembali.' });
    }
    const [orders, services, promos, reviews, settings, audits] = await Promise.all([
      storeRepo.getOrders(),
      storeRepo.getServices(true),
      storeRepo.getPromos(false),
      storeRepo.getReviews(false),
      storeRepo.getSettings(),
      storeRepo.getAudits(60),
    ]);
    const customers = buildCustomerSummaries(orders);
    res.json({ orders, services, promos, reviews, customers, settings, audits });
  });

  // Admin update order
  app.patch('/api/admin/orders/:code', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    const body = req.body ?? {};
    if (body.status && body.status !== existing.status) {
      const nextStatus = asStatus(String(body.status));
      if (!canTransition(existing.status, nextStatus) && !body.forceStatus) {
        return res.status(400).json({ error: `Transisi dari ${existing.status} ke ${nextStatus} tidak valid.` });
      }
    }

    const updated = await storeRepo.updateOrder(code, {
      status: body.status ? asStatus(String(body.status)) : undefined,
      paid: typeof body.paid === 'boolean' ? body.paid : undefined,
      payment_status: body.payment_status,
      price:
        body.price !== undefined
          ? body.price === null || body.price === ''
            ? null
            : Math.max(0, Number(body.price))
          : undefined,
      admin_note: body.admin_note !== undefined ? String(body.admin_note) : undefined,
      deadline_at:
        body.deadline_at !== undefined
          ? body.deadline_at
            ? String(body.deadline_at)
            : null
          : undefined,
    });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    await storeRepo.addAudit(auth.actor, 'ORDER_UPDATED', code, `status=${updated.status}, paid=${String(updated.paid)}`);

    const env = getEnv();
    if (env.waConfigured && (updated.status !== existing.status || updated.paid !== existing.paid)) {
      const msg = formatStudioWhatsAppStatusUpdate({
        code: updated.code,
        name: updated.name,
        status: updated.status,
        price: updated.price,
        paid: updated.paid,
        note: updated.admin_note,
        trackUrl: `${env.siteUrl}/lacak/${updated.code}`,
      });
      const r = await sendWhatsAppMessage(updated.wa, msg);
      await storeRepo.enqueueWaOutbox(updated.wa, msg, `upd-${updated.code}-${Date.now()}`, r.ok, r.error);
    }

    res.json({ order: updated });
  });

  // Admin bulk order action
  app.post('/api/admin/orders/bulk', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const { codes, status, paid } = req.body ?? {};
    if (!Array.isArray(codes) || codes.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal satu pesanan.' });
    }
    const updated = await storeRepo.bulkUpdateOrders(codes.map(String), {
      status: status ? asStatus(String(status)) : undefined,
      paid: typeof paid === 'boolean' ? paid : undefined,
    });
    await storeRepo.addAudit(auth.actor, 'ORDER_BULK_UPDATE', `${updated} pesanan`, `status=${status || '-'}, paid=${String(paid)}`);
    res.json({ updated });
  });

  // Admin delete order
  app.delete('/api/admin/orders/:code', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const code = normalizeCode(req.params.code);
    const ok = await storeRepo.deleteOrder(code);
    if (!ok) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'ORDER_DELETED', code, 'Pesanan dihapus');
    res.json({ ok: true });
  });

  // Admin services CRUD
  app.post('/api/admin/services', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    if (name.length < 2) return res.status(400).json({ error: 'Nama layanan wajib diisi.' });
    const id =
      String(body.id ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') || `svc-${Date.now()}`;
    const existing = await storeRepo.getServices(true);
    const service: Service = {
      id,
      name,
      blurb: String(body.blurb ?? '').trim() || 'Layanan desain & cetak in.torma.',
      category: body.category === 'print' || body.category === 'other' ? body.category : 'design',
      pricing_model: body.pricing_model === 'area' || body.pricing_model === 'per_unit' ? body.pricing_model : 'flat',
      unit_label: String(body.unit_label ?? '').trim(),
      price_from: Math.max(0, Number(body.price_from ?? 0)),
      min_price: Math.max(0, Number(body.min_price ?? body.price_from ?? 0)),
      min_qty: Math.max(1, Number(body.min_qty ?? 1)),
      max_qty: Math.max(1, Number(body.max_qty ?? 10000)),
      round_to: Math.max(0, Number(body.round_to ?? 0)),
      min_area_m2: Math.max(0.1, Number(body.min_area_m2 ?? 1)),
      requires_file: Boolean(body.requires_file),
      days: Math.max(1, Number(body.days ?? 2)),
      sort: existing.length + 1,
      active: true,
      price_note: String(body.price_note ?? '').trim(),
      option_groups: Array.isArray(body.option_groups) ? body.option_groups : [],
    };
    try {
      const created = await storeRepo.createService(service);
      await storeRepo.addAudit(auth.actor, 'SERVICE_CREATED', id, name);
      res.status(201).json({ service: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat layanan.' });
    }
  });

  app.patch('/api/admin/services/:id', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const body = req.body ?? {};
    const updated = await storeRepo.updateService(req.params.id, {
      ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
      ...(body.blurb !== undefined ? { blurb: String(body.blurb).trim() } : {}),
      ...(body.price_from !== undefined ? { price_from: Math.max(0, Number(body.price_from)) } : {}),
      ...(body.min_price !== undefined ? { min_price: Math.max(0, Number(body.min_price)) } : {}),
      ...(body.days !== undefined ? { days: Math.max(1, Number(body.days)) } : {}),
      ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
      ...(body.price_note !== undefined ? { price_note: String(body.price_note).trim() } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.pricing_model !== undefined ? { pricing_model: body.pricing_model } : {}),
      ...(body.unit_label !== undefined ? { unit_label: String(body.unit_label).trim() } : {}),
    });
    if (!updated) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'SERVICE_UPDATED', updated.id, `${updated.name} · aktif=${String(updated.active)}`);
    res.json({ service: updated });
  });

  app.delete('/api/admin/services/:id', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    await storeRepo.deleteService(req.params.id);
    await storeRepo.addAudit(auth.actor, 'SERVICE_DELETED', req.params.id, 'Layanan dinonaktifkan/dihapus');
    res.json({ ok: true });
  });

  // Admin promos CRUD
  app.post('/api/admin/promos', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const body = req.body ?? {};
    const code = String(body.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) return res.status(400).json({ error: 'Kode promo minimal 3 karakter.' });
    try {
      const promo = await storeRepo.createPromo({
        code,
        description: String(body.description ?? '').trim() || `Potongan kode ${code}`,
        type: body.type === 'fixed' ? 'fixed' : 'percent',
        value: Math.max(1, Number(body.value ?? 10)),
        min_order: Math.max(0, Number(body.min_order ?? 0)),
        max_discount: body.max_discount ? Math.max(0, Number(body.max_discount)) : null,
        active: true,
        used_count: 0,
      });
      await storeRepo.addAudit(auth.actor, 'PROMO_CREATED', code, promo.description);
      res.status(201).json({ promo });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat promo.' });
    }
  });

  app.patch('/api/admin/promos/:id', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const promo = await storeRepo.updatePromoActive(req.params.id, Boolean(req.body?.active));
    if (!promo) return res.status(404).json({ error: 'Promo tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'PROMO_UPDATED', promo.code, `aktif=${String(promo.active)}`);
    res.json({ promo });
  });

  app.delete('/api/admin/promos/:id', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    await storeRepo.deletePromo(req.params.id);
    await storeRepo.addAudit(auth.actor, 'PROMO_DELETED', req.params.id, 'Promo dihapus');
    res.json({ ok: true });
  });

  // Admin reviews moderation
  app.patch('/api/admin/reviews/:id', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const review = await storeRepo.moderateReview(req.params.id, Boolean(req.body?.approved));
    if (!review) return res.status(404).json({ error: 'Ulasan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'REVIEW_MODERATED', review.name, `tampil=${String(review.approved)}`);
    res.json({ review });
  });

  // Admin settings
  app.put('/api/admin/settings', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
    const body = req.body ?? {};
    const updated = await storeRepo.updateSettings({
      ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
      ...(body.bankName !== undefined ? { bankName: String(body.bankName).trim() } : {}),
      ...(body.bankAccount !== undefined ? { bankAccount: String(body.bankAccount).trim() } : {}),
      ...(body.bankHolder !== undefined ? { bankHolder: String(body.bankHolder).trim() } : {}),
      ...(body.note !== undefined ? { note: String(body.note).trim() } : {}),
      ...(body.waNumber !== undefined
        ? { waNumber: normalizeWA(String(body.waNumber)) || undefined }
        : {}),
      ...(body.waDisplay !== undefined ? { waDisplay: String(body.waDisplay).trim() } : {}),
      ...(body.reminderEnabled !== undefined
        ? { reminderEnabled: Boolean(body.reminderEnabled) }
        : {}),
      ...(body.digestEnabled !== undefined ? { digestEnabled: Boolean(body.digestEnabled) } : {}),
      ...(body.reorderEnabled !== undefined ? { reorderEnabled: Boolean(body.reorderEnabled) } : {}),
    });
    await storeRepo.addAudit(auth.actor, 'SETTINGS_UPDATED', 'pembayaran & wa', `${updated.bankName} ${updated.bankAccount}`);
    res.json({ settings: updated });
  });

  // Admin: verify a customer-uploaded file by inspecting its Google Drive metadata directly
app.post('/api/admin/drive/verify', async (req, res) => {
  const auth = verifyAdminHeader(req);
  if (!auth.ok) return res.status(401).json({ error: 'Unauthorized' });
  const env = getEnv();
  if (!env.driveEnabled) {
    return res.status(503).json({
      error: 'Google Drive belum diaktifkan. Atur kredensial & folder Drive terlebih dahulu.',
    });
  }

  const body = req.body ?? {};
  const url = String(body.url ?? '').trim();
  const rawFileId = String(body.fileId ?? '').trim();
  const orderCodeRaw = String(body.orderCode ?? '').trim();

  let fileId = rawFileId;
  if (!fileId && url) {
    fileId = extractDriveFileId(url) || '';
  }

  if (!fileId) {
    return res.status(400).json({
      error:
        'Tautan atau ID Google Drive tidak valid. Gunakan URL drive.google.com atau ID file langsung.',
    });
  }

  let orderCode = '';
  let expectedName = '';
  let expectedSummary = '';
  if (orderCodeRaw) {
    const normalized = normalizeCode(orderCodeRaw);
    const order = normalized ? await storeRepo.getOrderByCode(normalized) : null;
    if (!order) {
      return res.status(404).json({ error: `Pesanan ${normalized || orderCodeRaw} tidak ditemukan.` });
    }
    orderCode = order.code;
    expectedName = (order.file_name || '').trim();
    expectedSummary = (order.snapshot?.summary || '').toLowerCase();
  }

  try {
    const meta = await getDriveFileMeta(fileId);

    const checks: Array<{ key: string; tone: 'ok' | 'warn' | 'bad'; message: string }> = [];
    const inStudioFolder =
      Boolean(env.driveFolderId) &&
      Array.isArray(meta.parents) &&
      meta.parents.includes(env.driveFolderId);

    if (env.driveFolderId) {
      checks.push({
        key: 'folder',
        tone: inStudioFolder ? 'ok' : 'warn',
        message: inStudioFolder
          ? 'Berada di folder studio yang dikonfigurasi.'
          : 'File berada di luar folder studio — periksa apakah ini benar file pelanggan.',
      });
    }

    if (expectedName) {
      const expected = expectedName.toLowerCase();
      const actual = meta.name.toLowerCase();
      const matches = actual === expected;
      const fuzzier =
        !matches &&
        (actual.includes(expected.split('.')[0]) || expected.includes(actual.split('.')[0]));
      if (matches) {
        checks.push({
          key: 'name',
          tone: 'ok',
          message: `Nama file cocok dengan catatan pesanan (${meta.name}).`,
        });
      } else if (fuzzier) {
        checks.push({
          key: 'name',
          tone: 'warn',
          message: `Nama file mirip tetapi tidak identik: catatan "${expectedName}" vs Drive "${meta.name}".`,
        });
      } else {
        checks.push({
          key: 'name',
          tone: 'bad',
          message: `Nama file tidak cocok: catatan "${expectedName}" vs Drive "${meta.name}".`,
        });
      }
    }

    const mime = (meta.mimeType || '').toLowerCase();
    const suspiciousMime =
      !mime ||
      mime.includes('application/x-msdownload') ||
      mime.includes('application/x-msdos-program') ||
      mime.includes('application/x-sh') ||
      mime.includes('application/x-exe');
    checks.push({
      key: 'mime',
      tone: suspiciousMime ? 'bad' : 'ok',
      message: suspiciousMime
        ? `Tipe MIME mencurigakan: ${meta.mimeType}. Tolak & minta pelanggan mengirim ulang.`
        : `Tipe file: ${meta.mimeType || 'tidak diketahui'}.`,
    });

    if (meta.size <= 0) {
      checks.push({
        key: 'size',
        tone: 'warn',
        message: 'Ukuran file tercatat 0 byte — kemungkinan file kosong atau folder Drive.',
      });
    } else if (meta.size > 200 * 1024 * 1024) {
      checks.push({
        key: 'size',
        tone: 'warn',
        message: `Ukuran file ${formatBytes(meta.size)} melebihi batas unggah studio (200 MB).`,
      });
    } else if (expectedSummary.includes('pdf') && mime !== 'application/pdf') {
      checks.push({
        key: 'format',
        tone: 'warn',
        message: `Pesanan tampak meminta PDF, tetapi file Drive bertipe ${meta.mimeType}.`,
      });
    }

    let tamperedHint = '';
    if (meta.createdTime && meta.modifiedTime) {
      const c = new Date(meta.createdTime).getTime();
      const m = new Date(meta.modifiedTime).getTime();
      if (Number.isFinite(c) && Number.isFinite(m) && m - c > 5 * 60_000) {
        tamperedHint = `File dimodifikasi ${formatTimeAgo(m)} setelah dibuat — pastikan ini revisi yang dikehendaki.`;
      }
    }
    if (tamperedHint) {
      checks.push({ key: 'recency', tone: 'warn', message: tamperedHint });
    }

    const allOk = checks.every((c) => c.tone === 'ok');
    const anyBad = checks.some((c) => c.tone === 'bad');
    const summary = anyBad
      ? 'Ditemukan catatan penting — tinjau dulu sebelum menerima pesanan.'
      : allOk
      ? 'Semua pemeriksaan lulus. File aman untuk dilanjutkan ke produksi.'
      : 'File dapat diterima dengan beberapa catatan minor.';

    await storeRepo.addAudit(
      auth.actor,
      'DRIVE_FILE_VERIFIED',
      orderCode || fileId,
      `${meta.name} · ${meta.mimeType} · ${formatBytes(meta.size)} · folder=${inStudioFolder ? 'ok' : 'luar'}`,
    );

    res.json({
      ok: true,
      summary,
      orderCode: orderCode || null,
      fileId: meta.id,
      file: {
        id: meta.id,
        name: meta.name,
        mimeType: meta.mimeType,
        size: meta.size,
        sizeLabel: formatBytes(meta.size),
        webViewLink: meta.webViewLink,
        createdTime: meta.createdTime ?? null,
        modifiedTime: meta.modifiedTime ?? null,
        md5Checksum: meta.md5Checksum ?? null,
        version: meta.version ?? null,
        owners: meta.owners ?? [],
        parents: meta.parents ?? [],
        inStudioFolder,
      },
      checks,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal memverifikasi file di Google Drive.',
    });
  }
});

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const fixed = value >= 10 || unitIndex === 0 ? Math.round(value) : value.toFixed(1);
  return `${fixed} ${units[unitIndex]}`;
}

function formatTimeAgo(ms: number): string {
  const diff = Date.now() - ms;
  if (!Number.isFinite(diff) || diff <= 0) return 'baru saja';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} bulan`;
  return `${Math.floor(months / 12)} tahun`;
}

return app;
}
