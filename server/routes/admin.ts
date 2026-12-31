/**
 * Admin route handlers — seluruh endpoint di bawah /api/admin.
 * Setiap handler memverifikasi header Authorization admin secara eksplisit.
 */
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { configRepo } from '../lib/config-store';
import { logger } from '../logger';
import { formatStudioWhatsAppStatusUpdate } from '../../src/lib/gateway-config';
import { lookupWhatsAppStatus, sendWhatsAppMessage } from '../gateways/whatsapp';
import { notifyCustomer } from '../gateways/notifications';
import { buildIntegrationProviders, testIntegrationProvider } from '../lib/integrations-registry';
import { bloodWebhookBackoffSec, getBloodWasmDiagnostics } from '../lib/blood-wasm';
import { isPushConfigured } from '../gateways/push';
import { extractDriveFileId, getDriveFileMeta } from '../gateways/drive';
import { normalizeCode, normalizeWA } from '../../src/lib/format';
import { asStatus, canTransition, STATUS_META } from '../../src/lib/status';
import { buildCustomerSummaries } from '../../src/lib/analytics';
import { parseCustomerFollowUpInput } from '../../src/lib/customer-followup';
import { generateSpkPdfBytes } from '../lib/spk-pdf';
import { sanitizeProductionTasks } from '../../src/lib/production';
import { normalizeQcRecord, qcCompletionBlocker, sanitizeQcPatch } from '../../src/lib/qc';
import { sanitizeWorkflowPatch, workflowCompletionBlocker } from '../../src/lib/workflow';
import {
  blokirMulaiProduksi,
  blokirPenyelesaianSpk,
  blokirPerubahanQc,
  evaluasiAntreanSpk,
} from '../../src/lib/spk-engine';
import { applyPickup } from '../../src/lib/pickup';
import { buildPaymentReminderMessage, isPaymentReminderEligible } from '../../src/lib/payment-reminder';
import { auditServicePricing, summarizePricingAudit } from '../../src/lib/pricing';
import { validateInventoryItemInput, validateInventoryOrderReference } from '../../src/lib/inventory';
import { auditMutasi } from '../../src/lib/stok-audit';
import {
  calculatePurchaseOrderTotal,
  normalizePurchaseOrderLines,
  normalizePurchaseOrderReceipts,
  normalizeSupplierInput,
  validatePurchaseOrderInput,
  validateSupplierInput,
} from '../../src/lib/procurement';
import {
  signAdminTokenWithJti,
  verifyAdminHeader,
  checkAdminAnyPermission,
  checkAdminPermission,
} from '../lib/middleware';
import { recordAdminSession, revokeAdminSession } from '../lib/admin-sessions';
import { authLimiter } from '../lib/rate-limit';
import {
  adminChangePasswordRequestSchema,
  adminCreateUserRequestSchema,
  adminFieldPatchRequestSchema,
  adminOrderPatchRequestSchema,
  adminUserRolesRequestSchema,
} from '../lib/request-schemas';
import { getPermissionsForRoles, rolesHavePermission } from '../../src/lib/rbac';
import type { InventoryCategory, InventoryMovementType, OrderWorkflow, PaymentReviewStatus, ProductionTask, QcRecord, Service } from '../../src/lib/types';

export function mountAdminRoutes(app: express.Express): void {
  // Admin setup status check
  app.get('/api/admin/auth-status', async (_req, res) => {
    const status = await storeRepo.needsAdminSetup();
    const env = getEnv();
    // Hanya menandai konfigurasi, bukan nilai rahasianya. Di lokal, secret sementara
    // masih wajar karena hanya ada satu proses; di produksi login diblokir.
    res.json({
      ...status,
      secretConfigured: !env.adminSecretEphemeral,
      secretRequired: env.isProduction && env.adminSecretEphemeral,
    });
  });

  // Token admin ditandatangani dengan secret; tanpa secret tetap, login di produksi
  // akan tampak berhasil lalu langsung ditolak oleh instance lain. Tolak lebih awal
  // dengan pesan yang jelas alih-alih membiarkan admin menebak-nebak.
  const adminSecretMissing = (): boolean => {
    const env = getEnv();
    return env.isProduction && env.adminSecretEphemeral;
  };
  const adminSecretMissingError =
    'Konsol admin belum siap: ADMIN_SECRET belum diset di server. Hubungi pemilik deployment.';

  // One-time initial admin password setup (locked once claimed or ADMIN_PASSWORD is set)
  app.post('/api/admin/bootstrap', authLimiter(), async (req, res) => {
    if (adminSecretMissing()) {
      return res.status(503).json({ error: adminSecretMissingError, secretMissing: true });
    }
    const password = String(req.body?.password ?? '');
    const claimed = await storeRepo.claimInitialAdmin(password);
    if (!claimed.ok) {
      return res.status(409).json({ error: claimed.error || 'Setup awal admin sudah dikunci.' });
    }
    const signed = signAdminTokenWithJti(claimed.actor);
    await recordAdminSession(signed.jti, claimed.actor, signed.expiresAt);
    const token = signed.token;
    const roles = await storeRepo.getAdminRoles(claimed.actor).catch(() => []);
    const permissions = getPermissionsForRoles(roles);
    await storeRepo.addAudit(claimed.actor, 'ADMIN_BOOTSTRAP', 'auth', 'Setup password admin awal');
    res.status(201).json({ token, actor: claimed.actor, roles, permissions });
  });

  // Admin authentication
  app.post('/api/admin/login', authLimiter(), async (req, res) => {
    if (adminSecretMissing()) {
      logger.error('admin login ditolak: ADMIN_SECRET belum diset', { msg: 'admin secret missing' });
      return res.status(503).json({ error: adminSecretMissingError, secretMissing: true });
    }
    const password = String(req.body?.password ?? '');
    const verified = await storeRepo.verifyAdminPassword(password);
    if (!verified.ok) {
      // Catat percobaan gagal (tanpa menyimpan password) agar brute-force terlihat di audit log.
      await storeRepo
        .addAudit('unknown', 'ADMIN_LOGIN_FAILED', 'auth', 'Percobaan masuk admin gagal')
        .catch(() => undefined);
      return res.status(401).json({ error: 'Password admin tidak sesuai.' });
    }
    const roles = await storeRepo.getAdminRoles(verified.actor).catch(() => []);
    if (roles.length === 0) {
      await storeRepo
        .addAudit(verified.actor, 'ADMIN_LOGIN_DENIED_NO_ROLE', 'auth', 'Akun aktif tanpa role yang sah')
        .catch(() => undefined);
      return res.status(403).json({ error: 'Akun ini belum memiliki role aktif. Hubungi Owner.' });
    }
    const signed = signAdminTokenWithJti(verified.actor);
    // Catat sesi agar token ini bisa dicabut lewat logout.
    await recordAdminSession(signed.jti, verified.actor, signed.expiresAt);
    const permissions = getPermissionsForRoles(roles);
    await storeRepo
      .addAudit(verified.actor, 'ADMIN_LOGIN', 'auth', 'Masuk konsol admin')
      .catch((err) => {
        logger.error('gagal mencatat audit ADMIN_LOGIN', { err });
      });
    res.json({ token: signed.token, actor: verified.actor, roles, permissions });
  });

  // Sesi admin aktif (role berasal dari server, fail-closed tanpa fallback OWNER).
  app.get('/api/admin/me', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const permissions = getPermissionsForRoles(auth.roles);
    res.json({ actor: auth.actor, roles: auth.roles, permissions });
  });

  // Manajemen user & role (OWNER only).
  app.get('/api/admin/users', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'users:manage');
    if (!auth) return;
    const users = await storeRepo.listAdminUsersWithRoles();
    res.json({ users });
  });

  app.put('/api/admin/users/:username/roles', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'users:manage');
    if (!auth) return;
    const username = String(req.params.username ?? '').trim();
    const parsed = adminUserRolesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Daftar role tidak valid.' });
    }
    const roles = Array.from(new Set(parsed.data.roles));
    const result = await storeRepo.setAdminAccountRoles(username, roles);
    if (!result.ok) return res.status(400).json({ error: result.error || 'Gagal menyimpan role.' });
    await storeRepo.addAudit(auth.actor, 'ADMIN_ROLES_UPDATED', username, roles.join(', '));
    res.json({ ok: true, username, roles });
  });

  // Buat akun admin baru (OWNER-only via users:manage).
  app.post('/api/admin/users', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'users:manage');
    if (!auth) return;
    const parsed = adminCreateUserRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data akun tidak valid.' });
    }
    const { username, password, label, roles } = parsed.data;
    const result = await storeRepo.createAdminAccount({ username, password, label, roles });
    if (!result.ok) return res.status(result.status ?? 400).json({ error: result.error || 'Gagal membuat akun.' });
    await storeRepo.addAudit(auth.actor, 'ADMIN_ACCOUNT_CREATED', username, (roles ?? ['ADMIN']).join(', '));
    res.status(201).json({ ok: true, username });
  });


  // Ganti kata sandi milik akun pemanggil sendiri dari dalam aplikasi.
  app.post('/api/admin/password', authLimiter(), async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const parsed = adminChangePasswordRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Input password tidak valid.' });
    }
    const result = await storeRepo.changeAdminPassword(
      parsed.data.current,
      parsed.data.next,
      auth.actor,
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({ error: result.error });
    }
    await storeRepo.addAudit(
      auth.actor,
      'ADMIN_PASSWORD_CHANGED',
      'auth',
      'Kata sandi admin diubah dari aplikasi',
    );
    res.json({ ok: true });
  });

  /**
   * Logout admin. Dulu ini hanya membalas `{ok:true}` tanpa mencabut apa pun:
   * token yang sudah bocor tetap berlaku sampai 7 hari. Sekarang `jti` token
   * yang dikirim benar-benar dicabut, jadi token itu ditolak pada request
   * berikutnya (terbukti oleh server/lib/admin-sessions.test.ts).
   *
   * Tanpa token, endpoint tetap membalas ok agar klien lama tidak patah; klien
   * yang benar-benar ingin mencabut sesi mengirim Bearer token-nya.
   */
  app.post('/api/admin/logout', async (req, res) => {
    const auth = verifyAdminHeader(req);
    if (!auth.ok) {
      // Sudah tidak berlaku (kedaluwarsa/sudah dicabut) — hasil akhirnya sama
      // dengan logout berhasil, jadi jangan tampilkan galat ke pengguna.
      return res.json({ ok: true, revoked: false });
    }
    if (!auth.jti) {
      // Token lama tanpa penanda sesi tidak dapat dicabut.
      return res.json({ ok: true, revoked: false, reason: 'legacy-token' });
    }
    const revoked = await revokeAdminSession(auth.jti);
    await storeRepo
      .addAudit(auth.actor, 'ADMIN_LOGOUT', 'auth', 'Keluar dari konsol admin')
      .catch(() => undefined);
    return res.json({ ok: true, revoked });
  });

  // Admin Gateway & Env Diagnostics (non-secret status only)
  app.get('/api/admin/integrations', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const env = getEnv();
    const [dbHealth, waStatus, pushSubscriptions, pushConfigured, providers] = await Promise.all([
      storeRepo.checkHealth(),
      lookupWhatsAppStatus(),
      storeRepo.countPushSubscriptions('admin').catch(
        logger.swallow(0, { msg: 'countPushSubscriptions failed (integrations)' }),
      ),
      isPushConfigured(),
      buildIntegrationProviders(),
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
        adminSecretConfigured: !env.adminSecretEphemeral,
        cronConfigured: Boolean(env.cronSecret),
        vapidConfigured: pushConfigured,
        pushSubscriptions,
        adminPasswordEnabled: env.adminPasswordEnabled,
        waWebhookSecretConfigured: Boolean(env.waWebhookSecret),
      },
      providers,
    });
  });

  app.post('/api/admin/integrations/test/:provider', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const providerId = String(req.params.provider ?? '').trim();
    const result = await testIntegrationProvider(providerId);
    if (!result) {
      return res.status(404).json({ error: 'Provider integrasi tidak dikenali.' });
    }
    return res.json(result);
  });

  app.get('/api/admin/blood-status', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'dashboard:all']);
    if (!auth) return;
    const diag = await getBloodWasmDiagnostics();
    return res.json(diag);
  });

  app.get('/api/admin/webhooks/events', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'dashboard:all']);
    if (!auth) return;
    const rawLimit = Number(req.query.limit ?? 40);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 40;
    const [events, ...backoffSteps] = await Promise.all([
      storeRepo.listWebhookEvents(limit).catch(() => []),
      bloodWebhookBackoffSec(1),
      bloodWebhookBackoffSec(2),
      bloodWebhookBackoffSec(3),
      bloodWebhookBackoffSec(4),
      bloodWebhookBackoffSec(5),
      bloodWebhookBackoffSec(6),
      bloodWebhookBackoffSec(7),
    ]);
    const lastReceivedByProvider: Record<string, string> = {};
    for (const ev of events) {
      if (!ev.provider || lastReceivedByProvider[ev.provider]) continue;
      lastReceivedByProvider[ev.provider] = ev.received_at;
    }
    return res.json({
      events,
      total: events.length,
      lastReceivedByProvider,
      retryBackoffScheduleSec: backoffSteps.map((s) => s.seconds),
      backoffEngine: backoffSteps[0]?.engine ?? 'ts-fallback',
    });
  });

  // Admin dashboard state (dipagari permission dan di-scope per role).
  app.get('/api/admin/dashboard', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const canViewAll = rolesHavePermission(auth.roles, 'dashboard:all');
    const isFieldOnly =
      rolesHavePermission(auth.roles, 'field:view') &&
      !rolesHavePermission(auth.roles, 'order:review') &&
      !rolesHavePermission(auth.roles, 'production:view_queue');
    const canFollowUpCustomers = rolesHavePermission(auth.roles, 'customers:followup');
    const [allOrders, services, promos, reviews, settings, audits, messageUnread, proofStatus, customerFollowUps] = await Promise.all([
      storeRepo.getOrders(),
      storeRepo.getServices(true),
      storeRepo.getPromos(false),
      storeRepo.getReviews(false),
      storeRepo.getSettings(),
      canViewAll ? storeRepo.getAudits(60) : Promise.resolve([]),
      storeRepo.getStudioUnreadMessageCounts(),
      storeRepo.getLatestProofStatusByOrder(),
      canFollowUpCustomers ? storeRepo.getCustomerFollowUps({ limit: 1000 }) : Promise.resolve([]),
    ]);
    const orders = isFieldOnly ? allOrders.filter((order) => order.workflow.field.enabled) : allOrders;
    const customers = isFieldOnly ? [] : buildCustomerSummaries(orders);
    res.json({
      orders,
      services,
      promos,
      reviews,
      customers,
      customerFollowUps,
      canFollowUpCustomers,
      settings,
      audits,
      messageUnread,
      proofStatus,
    });
  });

  // Jurnal follow-up pelanggan (hanya role dengan izin customers:followup).
  app.get('/api/admin/customers/followups', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'customers:followup');
    if (!auth) return;
    const rawWa = String(req.query.wa ?? '').trim();
    const wa = rawWa ? normalizeWA(rawWa) : '';
    if (rawWa && !wa) {
      return res.status(400).json({ error: 'Nomor WhatsApp pelanggan tidak valid.' });
    }
    const followUps = await storeRepo.getCustomerFollowUps({
      ...(wa ? { customerWa: wa } : {}),
      limit: 500,
    });
    res.json({ followUps });
  });

  app.post('/api/admin/customers/followups', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'customers:followup');
    if (!auth) return;
    const rawWa = String(req.body?.customerWa ?? req.body?.customer_wa ?? '').trim();
    const wa = normalizeWA(rawWa);
    if (!wa) {
      return res.status(400).json({ error: 'Nomor WhatsApp pelanggan tidak valid.' });
    }
    const parsed = parseCustomerFollowUpInput(req.body ?? {}, new Date());
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const customer = await storeRepo.getCustomerProfile(wa);
    if (!customer) {
      return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    }
    const followUp = await storeRepo.createCustomerFollowUp({
      customerWa: wa,
      outcome: parsed.value.outcome,
      note: parsed.value.note,
      nextFollowUpAt: parsed.value.nextFollowUpAt,
      createdBy: auth.actor,
    });
    await storeRepo.addAudit(
      auth.actor,
      'CUSTOMER_FOLLOWUP_LOGGED',
      'jurnal-followup',
      `Follow-up pelanggan dicatat: ${followUp.outcome}${followUp.next_follow_up_at ? ` (jadwal berikutnya ${followUp.next_follow_up_at})` : ''}.`,
    );
    res.status(201).json({ followUp });
  });

  // Generator SPK PDF otomatis (A4 siap cetak) beserta nama folder kerja.
  app.get('/api/admin/orders/:code/spk.pdf', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['production:view_queue', 'design:final_check', 'order:review']);
    if (!auth) return;
    const code = normalizeCode(String(req.params.code ?? ''));
    const order = await storeRepo.getOrderByCode(code);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    const proofs = await storeRepo.getOrderProofs(code, 50);
    const approved = [...proofs].reverse().find((p) => p.status === 'disetujui') ?? null;
    const bytes = await generateSpkPdfBytes(order, approved);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="SPK-${order.code}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(bytes));
  });

  // Mesin SPK: proyeksi tahap kanonik, gerbang, dan prioritas seluruh antrean.
  app.get('/api/admin/spk/engine', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'production:view_queue');
    if (!auth) return;
    const [orders, proofStatus] = await Promise.all([
      storeRepo.getOrders(),
      storeRepo.getLatestProofStatusByOrder(),
    ]);
    res.json(evaluasiAntreanSpk(orders, { proofStatusByCode: proofStatus }));
  });

  // Send one-off payment reminders through the configured WhatsApp gateway.
  app.post('/api/admin/orders/:code/payment-reminder', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'payment:confirm');
    if (!auth) return;

    const code = normalizeCode(String(req.params.code ?? ''));
    const order = await storeRepo.getOrderByCode(code);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (!isPaymentReminderEligible(order)) {
      return res.status(409).json({ error: 'Pesanan ini tidak memenuhi syarat untuk pengingat pembayaran.' });
    }

    const env = getEnv();
    if (!env.waConfigured) {
      return res.status(503).json({ error: 'Gateway WhatsApp belum dikonfigurasi.' });
    }

    const settings = await storeRepo.getSettings();
    const message = buildPaymentReminderMessage({
      code: order.code,
      name: order.name,
      serviceLabel: order.service_label,
      amount: order.price ?? 0,
      settings,
      trackUrl: `${env.siteUrl}/lacak/${order.code}`,
    });
    const result = await sendWhatsAppMessage(order.wa, message);
    await storeRepo.enqueueWaOutbox(
      order.wa,
      message,
      `admin-payment-reminder-${order.code}-${Date.now()}`,
      result.ok,
      result.error,
    );
    await storeRepo.addAudit(
      auth.actor,
      result.ok ? 'PAYMENT_REMINDER_SENT' : 'PAYMENT_REMINDER_FAILED',
      order.code,
      result.ok ? `Pengingat pembayaran dikirim melalui ${result.provider}.` : `Pengiriman gagal melalui ${result.provider}.`,
    );

    if (!result.ok) {
      return res.status(result.configured ? 502 : 503).json({
        error: result.error || 'Pengingat pembayaran gagal dikirim.',
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/inventory', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['inventory:manage', 'production:view_queue']);
    if (!auth) return;
    const [items, movements] = await Promise.all([
      storeRepo.getInventoryItems(),
      storeRepo.getInventoryMovements(100),
    ]);
    res.json({ items, movements, audit: auditMutasi(movements) });
  });

  app.post('/api/admin/inventory/items', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const input = {
      name: req.body?.name,
      category: req.body?.category,
      unit: req.body?.unit,
      minimum_quantity: req.body?.minimum_quantity,
    };
    const validationError = validateInventoryItemInput(input);
    if (validationError) return res.status(400).json({ error: validationError });
    const name = String(input.name).trim();
    const duplicate = (await storeRepo.getInventoryItems()).some(
      (item) => item.name.toLocaleLowerCase('id') === name.toLocaleLowerCase('id'),
    );
    if (duplicate) return res.status(409).json({ error: 'Nama bahan tersebut sudah terdaftar.' });
    const item = await storeRepo.createInventoryItem({
      name,
      category: input.category as InventoryCategory,
      unit: String(input.unit).trim(),
      minimum_quantity: Number(input.minimum_quantity),
    });
    await storeRepo.addAudit(auth.actor, 'INVENTORY_ITEM_CREATED', item.id, `Bahan baru: ${item.name}.`);
    res.status(201).json({ item });
  });

  app.patch('/api/admin/inventory/items/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const id = String(req.params.id ?? '');
    const current = (await storeRepo.getInventoryItems()).find((item) => item.id === id);
    if (!current) return res.status(404).json({ error: 'Bahan tidak ditemukan.' });
    const input = {
      name: req.body?.name,
      category: req.body?.category,
      unit: req.body?.unit,
      minimum_quantity: req.body?.minimum_quantity,
    };
    const validationError = validateInventoryItemInput(input);
    if (validationError) return res.status(400).json({ error: validationError });
    if (req.body?.active !== undefined && typeof req.body.active !== 'boolean') {
      return res.status(400).json({ error: 'Status aktif bahan tidak valid.' });
    }
    const name = String(input.name).trim();
    const duplicate = (await storeRepo.getInventoryItems()).some(
      (item) => item.id !== id && item.name.toLocaleLowerCase('id') === name.toLocaleLowerCase('id'),
    );
    if (duplicate) return res.status(409).json({ error: 'Nama bahan tersebut sudah terdaftar.' });
    const item = await storeRepo.updateInventoryItem(id, {
      name,
      category: input.category as InventoryCategory,
      unit: String(input.unit).trim(),
      minimum_quantity: Number(input.minimum_quantity),
      active: req.body?.active ?? current.active,
    });
    if (!item) return res.status(404).json({ error: 'Bahan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'INVENTORY_ITEM_UPDATED', item.id, `${item.name} diperbarui${item.active ? '.' : ' dan diarsipkan.'}`);
    res.json({ item });
  });

  app.post('/api/admin/inventory/items/:id/stocktake', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const rawQuantity = req.body?.quantity;
    const quantity = Number(rawQuantity);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (rawQuantity === undefined || rawQuantity === null || String(rawQuantity).trim() === '' ||
        !Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000_000 || Number(quantity.toFixed(3)) !== quantity) {
      return res.status(400).json({ error: 'Jumlah fisik harus nol atau lebih (maksimal 3 angka desimal).' });
    }
    if (!note || note.length > 200) {
      return res.status(400).json({ error: 'Catatan stock opname wajib diisi (maksimal 200 karakter).' });
    }
    const result = await storeRepo.adjustInventoryToCount(
      String(req.params.id ?? ''), quantity, note, auth.actor,
    );
    if (!result) return res.status(404).json({ error: 'Bahan tidak ditemukan atau sudah diarsipkan.' });
    if (!result.movement) {
      await storeRepo.addAudit(
        auth.actor,
        'INVENTORY_STOCKTAKE_UNCHANGED',
        result.item.id,
        `Stock opname ${result.item.name}: jumlah fisik ${quantity} ${result.item.unit}; saldo sudah sesuai. ${note}`,
      );
      return res.json({ item: result.item, movement: null, unchanged: true });
    }
    await storeRepo.addAudit(
      auth.actor,
      'INVENTORY_STOCKTAKE_ADJUSTED',
      result.item.id,
      `Stock opname ${result.item.name}: ${result.movement.previous_quantity} → ${result.movement.new_quantity} ${result.item.unit}. ${note}`,
    );
    res.status(201).json({ item: result.item, movement: result.movement, unchanged: false });
  });

  app.post('/api/admin/inventory/items/:id/movements', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const type = req.body?.type;
    const quantity = Number(req.body?.quantity);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (type !== 'in' && type !== 'out') {
      return res.status(400).json({ error: 'Jenis transaksi stok tidak valid.' });
    }
    const orderReference = validateInventoryOrderReference(type as InventoryMovementType, req.body?.order_code);
    if (orderReference.error) return res.status(400).json({ error: orderReference.error });
    if (orderReference.orderCode && !(await storeRepo.getOrderByCode(orderReference.orderCode))) {
      return res.status(404).json({ error: 'Pesanan terkait tidak ditemukan.' });
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000 || Number(quantity.toFixed(3)) !== quantity) {
      return res.status(400).json({ error: 'Jumlah harus lebih dari nol (maksimal 3 angka desimal).' });
    }
    if (!note || note.length > 200) {
      return res.status(400).json({ error: 'Catatan transaksi wajib diisi (maksimal 200 karakter).' });
    }
    const movement = await storeRepo.recordInventoryMovement(
      String(req.params.id ?? ''), type as InventoryMovementType, quantity, note, auth.actor,
      orderReference.orderCode,
    );
    if (!movement) {
      const item = (await storeRepo.getInventoryItems()).find((candidate) => candidate.id === req.params.id);
      return res.status(item?.active ? 409 : 404).json({
        error: item?.active ? 'Stok tidak mencukupi untuk transaksi keluar.' : 'Bahan tidak ditemukan atau sudah diarsipkan.',
      });
    }
    await storeRepo.addAudit(
      auth.actor,
      type === 'in' ? 'INVENTORY_STOCK_IN' : 'INVENTORY_STOCK_OUT',
      movement.item_id,
      `${type === 'in' ? 'Stok masuk' : 'Stok keluar'} ${movement.quantity} ${movement.item_name}; ${movement.previous_quantity} → ${movement.new_quantity}.${movement.order_code ? ` Pesanan ${movement.order_code}.` : ''} ${movement.note}`,
    );
    res.status(201).json({ movement });
  });

  app.get('/api/admin/procurement', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const [suppliers, purchaseOrders] = await Promise.all([
      storeRepo.getSuppliers(true),
      storeRepo.getPurchaseOrders(200),
    ]);
    res.json({ suppliers, purchaseOrders });
  });

  app.post('/api/admin/suppliers', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const rawLeadDays = req.body?.lead_days;
    let leadDays = rawLeadDays;
    if (leadDays === undefined || leadDays === null || String(leadDays).trim() === '') {
      const leadCfg = await configRepo.resolveValue('inventory.reorder_lead_days').catch(() => null);
      const parsedLead = Number(leadCfg?.value);
      if (Number.isFinite(parsedLead) && parsedLead >= 0) leadDays = Math.round(parsedLead);
    }
    const raw = {
      name: req.body?.name,
      contact_name: req.body?.contact_name,
      wa: req.body?.wa,
      email: req.body?.email,
      address: req.body?.address,
      lead_days: leadDays,
      notes: req.body?.notes,
    };
    const validationError = validateSupplierInput(raw);
    if (validationError) return res.status(400).json({ error: validationError });
    const values = normalizeSupplierInput(raw);
    const duplicate = (await storeRepo.getSuppliers(true)).find(
      (supplier) => supplier.name.toLocaleLowerCase('id') === values.name.toLocaleLowerCase('id'),
    );
    if (duplicate) return res.status(409).json({ error: 'Nama pemasok tersebut sudah terdaftar.' });
    const supplier = await storeRepo.createSupplier(values);
    await storeRepo.addAudit(
      auth.actor,
      'SUPPLIER_CREATED',
      supplier.id,
      `Pemasok baru: ${supplier.name}${supplier.wa ? ` (${supplier.wa})` : ''}.`,
    );
    res.status(201).json({ supplier });
  });

  app.patch('/api/admin/suppliers/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const id = String(req.params.id ?? '');
    const current = (await storeRepo.getSuppliers(true)).find((supplier) => supplier.id === id);
    if (!current) return res.status(404).json({ error: 'Pemasok tidak ditemukan.' });
    if (req.body?.active !== undefined && typeof req.body.active !== 'boolean') {
      return res.status(400).json({ error: 'Status aktif pemasok tidak valid.' });
    }
    const raw = {
      name: req.body?.name ?? current.name,
      contact_name: req.body?.contact_name ?? current.contact_name,
      wa: req.body?.wa ?? current.wa,
      email: req.body?.email ?? current.email,
      address: req.body?.address ?? current.address,
      lead_days: req.body?.lead_days ?? current.lead_days,
      notes: req.body?.notes ?? current.notes,
    };
    const validationError = validateSupplierInput(raw);
    if (validationError) return res.status(400).json({ error: validationError });
    const values = normalizeSupplierInput(raw);
    const duplicate = (await storeRepo.getSuppliers(true)).find(
      (supplier) => supplier.id !== id && supplier.name.toLocaleLowerCase('id') === values.name.toLocaleLowerCase('id'),
    );
    if (duplicate) return res.status(409).json({ error: 'Nama pemasok tersebut sudah terdaftar.' });
    const nextActive = req.body?.active ?? current.active;
    if (current.active && !nextActive) {
      const openOrder = (await storeRepo.getPurchaseOrders(1000)).find(
        (order) => order.supplier_id === id && (order.status === 'draft' || order.status === 'dipesan'),
      );
      if (openOrder) {
        return res.status(409).json({
          error: `Pemasok masih memiliki PO berjalan ${openOrder.code}. Terima atau batalkan PO tersebut terlebih dahulu.`,
        });
      }
    }
    const supplier = await storeRepo.updateSupplier(id, { ...values, active: nextActive });
    if (!supplier) return res.status(404).json({ error: 'Pemasok tidak ditemukan.' });
    await storeRepo.addAudit(
      auth.actor,
      'SUPPLIER_UPDATED',
      supplier.id,
      `${supplier.name} diperbarui${supplier.active ? '.' : ' dan diarsipkan.'}`,
    );
    res.json({ supplier });
  });

  app.post('/api/admin/purchase-orders', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const header = {
      supplier_id: req.body?.supplier_id,
      expected_at: req.body?.expected_at ?? '',
      note: req.body?.note ?? '',
    };
    const headerError = validatePurchaseOrderInput(header);
    if (headerError) return res.status(400).json({ error: headerError });

    const supplierId = String(header.supplier_id).trim();
    const supplier = (await storeRepo.getSuppliers(true)).find((entry) => entry.id === supplierId);
    if (!supplier) return res.status(404).json({ error: 'Pemasok tidak ditemukan.' });
    if (!supplier.active) return res.status(409).json({ error: 'Pemasok sudah diarsipkan.' });

    const items = await storeRepo.getInventoryItems();
    const parsedLines = normalizePurchaseOrderLines(req.body?.lines, items);
    if (parsedLines.error) return res.status(400).json({ error: parsedLines.error });
    const total = calculatePurchaseOrderTotal(parsedLines.lines);

    const purchaseOrder = await storeRepo.createPurchaseOrder({
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      expected_at: header.expected_at ? String(header.expected_at) : null,
      note: String(header.note).trim(),
      lines: parsedLines.lines,
      total,
      actor: auth.actor,
    });
    await storeRepo.addAudit(
      auth.actor,
      'PURCHASE_ORDER_CREATED',
      purchaseOrder.id,
      `${purchaseOrder.code} untuk ${supplier.name}: ${parsedLines.lines.length} bahan, total Rp${total.toLocaleString('id-ID')}.`,
    );
    res.status(201).json({ purchaseOrder });
  });

  app.patch('/api/admin/purchase-orders/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const id = String(req.params.id ?? '');
    const current = await storeRepo.getPurchaseOrder(id);
    if (!current) return res.status(404).json({ error: 'Pesanan pembelian tidak ditemukan.' });
    if (current.status !== 'draft') {
      return res.status(409).json({ error: 'Hanya PO berstatus draft yang dapat diubah.' });
    }
    const header = {
      supplier_id: req.body?.supplier_id,
      expected_at: req.body?.expected_at ?? '',
      note: req.body?.note ?? '',
    };
    const headerError = validatePurchaseOrderInput(header);
    if (headerError) return res.status(400).json({ error: headerError });
    const supplierId = String(header.supplier_id).trim();
    const supplier = (await storeRepo.getSuppliers(true)).find((entry) => entry.id === supplierId);
    if (!supplier) return res.status(404).json({ error: 'Pemasok tidak ditemukan.' });
    if (!supplier.active) return res.status(409).json({ error: 'Pemasok sudah diarsipkan.' });

    const items = await storeRepo.getInventoryItems();
    const parsedLines = normalizePurchaseOrderLines(req.body?.lines, items);
    if (parsedLines.error) return res.status(400).json({ error: parsedLines.error });
    const total = calculatePurchaseOrderTotal(parsedLines.lines);
    const purchaseOrder = await storeRepo.updatePurchaseOrder(id, {
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      expected_at: header.expected_at ? String(header.expected_at) : null,
      note: String(header.note).trim(),
      lines: parsedLines.lines,
      total,
    });
    if (!purchaseOrder) return res.status(409).json({ error: 'PO sudah berubah; muat ulang data.' });
    await storeRepo.addAudit(
      auth.actor,
      'PURCHASE_ORDER_UPDATED',
      purchaseOrder.id,
      `${purchaseOrder.code} diperbarui: ${parsedLines.lines.length} bahan, total Rp${total.toLocaleString('id-ID')}.`,
    );
    res.json({ purchaseOrder });
  });

  app.post('/api/admin/purchase-orders/:id/order', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const purchaseOrder = await storeRepo.markPurchaseOrderOrdered(String(req.params.id ?? ''));
    if (!purchaseOrder) {
      return res.status(409).json({ error: 'Hanya PO draft yang dapat ditandai dipesan.' });
    }
    await storeRepo.addAudit(
      auth.actor,
      'PURCHASE_ORDER_ORDERED',
      purchaseOrder.id,
      `${purchaseOrder.code} ditandai dipesan ke ${purchaseOrder.supplier_name}.`,
    );
    res.json({ purchaseOrder });
  });

  app.post('/api/admin/purchase-orders/:id/receive', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const id = String(req.params.id ?? '');
    const existing = await storeRepo.getPurchaseOrder(id);
    if (!existing) return res.status(404).json({ error: 'Pesanan pembelian tidak ditemukan.' });
    if (existing.status !== 'draft' && existing.status !== 'dipesan') {
      return res.status(409).json({ error: 'PO ini sudah selesai dan tidak dapat diterima lagi.' });
    }
    const parsed = normalizePurchaseOrderReceipts(existing, req.body?.lines);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const purchaseOrder = await storeRepo.receivePurchaseOrder(id, auth.actor, parsed.receipts);
    if (!purchaseOrder) {
      return res.status(409).json({
        error: 'PO berubah saat diproses. Muat ulang data lalu coba lagi.',
      });
    }
    const done = purchaseOrder.status === 'diterima';
    await storeRepo.addAudit(
      auth.actor,
      'PURCHASE_ORDER_RECEIVED',
      purchaseOrder.id,
      `${purchaseOrder.code} ${done ? 'diterima lengkap' : 'diterima sebagian'} dari ${purchaseOrder.supplier_name}; ${parsed.receipts.length} bahan ditambahkan ke stok.${done ? '' : ' Sisa PO masih berjalan.'}`,
    );
    res.json({ purchaseOrder });
  });

  app.post('/api/admin/purchase-orders/:id/cancel', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const purchaseOrder = await storeRepo.cancelPurchaseOrder(String(req.params.id ?? ''));
    if (!purchaseOrder) {
      return res.status(409).json({ error: 'PO ini tidak dapat dibatalkan lagi.' });
    }
    await storeRepo.addAudit(
      auth.actor,
      'PURCHASE_ORDER_CANCELLED',
      purchaseOrder.id,
      `${purchaseOrder.code} dibatalkan.`,
    );
    res.json({ purchaseOrder });
  });

  // Admin create manual/offline order (Phase 2 intake minimum).
  app.post('/api/admin/orders', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'order:review');
    if (!auth) return;
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    const wa = normalizeWA(String(body.wa ?? ''));
    const brief = String(body.brief ?? '').trim();
    const fileLink = String(body.fileLink ?? body.file_link ?? '').trim();
    const fileName = String(body.fileName ?? body.file_name ?? '').trim();
    const serviceId = String(body.serviceId ?? body.service_id ?? '').trim();
    const orderTypeRaw = String(body.orderType ?? body.order_type ?? 'OFFLINE_STORE').trim().toUpperCase();
    const orderType = (['ONLINE', 'OFFLINE_STORE', 'OFFLINE_WHATSAPP'] as const).includes(orderTypeRaw as any)
      ? (orderTypeRaw as 'ONLINE' | 'OFFLINE_STORE' | 'OFFLINE_WHATSAPP')
      : 'OFFLINE_STORE';
    const fileStatusRaw = String(body.fileStatus ?? body.file_status ?? '').trim().toLowerCase();
    const specSummary = String(body.specSummary ?? body.spec_summary ?? '').trim();
    const deadlineAt = body.deadlineAt || body.deadline_at ? String(body.deadlineAt || body.deadline_at) : null;
    const qty = body.qty === '' || body.qty == null ? null : Number(body.qty);
    const widthCm = body.widthCm === '' || body.widthCm == null ? null : Number(body.widthCm);
    const heightCm = body.heightCm === '' || body.heightCm == null ? null : Number(body.heightCm);
    const price = body.price === '' || body.price == null ? null : Math.max(0, Number(body.price));

    if (name.length < 2) return res.status(400).json({ error: 'Nama pelanggan minimal 2 karakter.' });
    if (!wa) return res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
    if (brief.length < 3) return res.status(400).json({ error: 'Catatan/brief minimal 3 karakter.' });

    const services = await storeRepo.getServices(true);
    const service =
      services.find((s) => s.id === serviceId) ??
      services.find((s) => s.id === 'lain') ??
      services[0];
    if (!service) return res.status(400).json({ error: 'Layanan belum tersedia. Tambahkan layanan dulu.' });

    const normalizedQty = Number.isFinite(qty as number) && (qty as number) > 0 ? Math.floor(qty as number) : null;
    const normalizedWidth = Number.isFinite(widthCm as number) && (widthCm as number) > 0 ? Number(widthCm) : null;
    const normalizedHeight = Number.isFinite(heightCm as number) && (heightCm as number) > 0 ? Number(heightCm) : null;
    const normalizedPrice = Number.isFinite(price as number) ? Number(price) : null;
    const normalizedDeadline = deadlineAt && !Number.isNaN(new Date(deadlineAt).getTime()) ? new Date(deadlineAt).toISOString() : null;

    const order = await storeRepo.createOrder({
      service,
      name,
      wa,
      brief,
      fileLink,
      fileName: fileName || undefined,
      qty: normalizedQty,
      widthCm: normalizedWidth,
      heightCm: normalizedHeight,
      unitRate: null,
      subtotal: normalizedPrice,
      discountAmount: 0,
      promoCode: '',
      total: normalizedPrice,
      deadlineAt: normalizedDeadline,
      snapshot: null,
      orderType,
      fileStatus: (fileStatusRaw || undefined) as any,
      specSummary,
    });

    await storeRepo.addAudit(auth.actor, 'ORDER_CREATED_MANUAL', order.code, `Manual ${orderType} ${service.name}`);
    res.status(201).json({ order });
  });

  // Admin update order (RBAC per-field + validasi Zod + audit perubahan sensitif)
  app.patch('/api/admin/orders/:code', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const parsedBody = adminOrderPatchRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'Perubahan pesanan tidak valid.' });
    }
    const body = parsedBody.data;
    const workflowObj =
      body.workflow && typeof body.workflow === 'object' && !Array.isArray(body.workflow)
        ? (body.workflow as Record<string, unknown>)
        : null;
    const workflowKeys = workflowObj ? Object.keys(workflowObj) : [];
    const touchesFieldOnly =
      body.workflow !== undefined && workflowKeys.length === 1 && workflowKeys[0] === 'field';
    const touchesPayment = body.paid !== undefined || body.payment_status !== undefined;
    const touchesOrderReview =
      body.status !== undefined ||
      body.forceStatus !== undefined ||
      body.price !== undefined ||
      body.admin_note !== undefined ||
      body.deadline_at !== undefined ||
      body.order_type !== undefined ||
      body.file_status !== undefined ||
      body.spec_summary !== undefined ||
      body.priority !== undefined ||
      body.customer_notified !== undefined;
    const touchesProduction = body.production_tasks !== undefined;
    const touchesQc = body.qc !== undefined;
    const touchesDesign = body.workflow !== undefined && !touchesFieldOnly;

    if (touchesPayment && !rolesHavePermission(auth.roles, 'payment:confirm')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah status pembayaran.' });
    }
    if (touchesOrderReview && !rolesHavePermission(auth.roles, 'order:review')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah detail pesanan.' });
    }
    if (touchesProduction && !rolesHavePermission(auth.roles, 'production:update') && !rolesHavePermission(auth.roles, 'order:review')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah checklist produksi.' });
    }
    if (touchesQc && !rolesHavePermission(auth.roles, 'qc:manage')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah hasil QC.' });
    }
    if (touchesDesign && !rolesHavePermission(auth.roles, 'design:final_check')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah tahap desain/SPK.' });
    }
    if (touchesFieldOnly && !rolesHavePermission(auth.roles, 'field:update')) {
      return res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengubah tugas lapangan.' });
    }
    if (!touchesPayment && !touchesOrderReview && !touchesProduction && !touchesQc && !touchesDesign && !touchesFieldOnly) {
      if (!rolesHavePermission(auth.roles, 'order:review')) {
        return res.status(403).json({ error: 'Akses ditolak: role Anda tidak memiliki izin untuk tindakan ini.' });
      }
    }

    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    let nextProductionTasks: ProductionTask[] | undefined;
    if (body.production_tasks !== undefined) {
      const sanitized = sanitizeProductionTasks(
        body.production_tasks,
        existing.production_tasks ?? [],
      );
      if (!sanitized) {
        return res.status(400).json({ error: 'Checklist produksi tidak valid.' });
      }
      nextProductionTasks = sanitized;
    }
    const currentQc = normalizeQcRecord(existing.qc);
    let nextQc: QcRecord | undefined;
    if (body.qc !== undefined) {
      const parsed = sanitizeQcPatch(body.qc, currentQc, Date.now(), code);
      if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
      nextQc = parsed;
    }
    const effectiveQc = nextQc ?? currentQc;
    let nextWorkflow: OrderWorkflow | undefined;
    if (body.workflow !== undefined) {
      const safeWorkflowInput =
        workflowObj && !rolesHavePermission(auth.roles, 'field:update')
          ? Object.fromEntries(Object.entries(workflowObj).filter(([key]) => key !== 'field'))
          : body.workflow;
      const parsed = sanitizeWorkflowPatch(
        safeWorkflowInput,
        existing.workflow,
        auth.actor,
        code,
      );
      if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
      nextWorkflow = parsed;
    }
    const effectiveWorkflow = nextWorkflow ?? existing.workflow;
    const requestedStatus = body.status ? asStatus(String(body.status)) : existing.status;
    const statusChanges = Boolean(body.status && requestedStatus !== existing.status);

    if (statusChanges) {
      if (!canTransition(existing.status, requestedStatus) && !body.forceStatus) {
        return res.status(400).json({ error: `Transisi dari ${existing.status} ke ${requestedStatus} tidak valid.` });
      }
      // Payment gate (roadmap): produksi/penyelesaian butuh pembayaran terkonfirmasi.
      // Sengaja TIDAK bisa dilewati forceStatus (aturan uang). Pakai status bayar efektif
      // (body bila dikirim, kalau tidak nilai existing) agar simpan satu-kali tetap sah.
      const effectivePaid = typeof body.paid === 'boolean' ? body.paid : existing.paid;
      // Kompatibilitas row lama: nilai 'paid' tetap diterima di runtime meski tidak masuk union PaymentReviewStatus.
      const effectivePaymentStatus = (body.payment_status ?? existing.payment_status) as PaymentReviewStatus;
      const paymentBlocker =
        requestedStatus === 'dikerjakan' || requestedStatus === 'selesai'
          ? blokirMulaiProduksi({ paid: effectivePaid, payment_status: effectivePaymentStatus })
          : null;
      if (paymentBlocker) {
        return res.status(409).json({ error: paymentBlocker });
      }
    }

    // QC adalah gerbang terakhir: pesanan hanya boleh selesai dengan hasil lolos
    // (atau tidak wajib untuk data lama). Pesanan yang sudah selesai harus dibuka
    // kembali sebelum hasil QC bisa diubah menjadi belum/rework.
    if (existing.status === 'selesai' && !statusChanges && nextQc) {
      const qcEditBlocker = blokirPerubahanQc(existing, nextQc);
      if (qcEditBlocker) {
        return res.status(409).json({ error: qcEditBlocker });
      }
    }
    if (requestedStatus === 'selesai') {
      const [latestProof] = await storeRepo.getOrderProofs(code, 1);
      const completionBlocker = blokirPenyelesaianSpk(
        { workflow: effectiveWorkflow, qc: effectiveQc },
        { proofStatus: latestProof?.status },
      );
      if (completionBlocker) {
        // Pertahankan field diagnostik lama agar klien yang membacanya tidak patah.
        if (workflowCompletionBlocker(effectiveWorkflow)) {
          return res.status(409).json({
            error: completionBlocker,
            designStage: effectiveWorkflow.design_stage,
          });
        }
        if (qcCompletionBlocker(effectiveQc)) {
          return res.status(409).json({ error: completionBlocker, qcStatus: effectiveQc.status });
        }
        return res.status(409).json({ error: completionBlocker });
      }
    }

    const nextOrderType = body.order_type !== undefined ? String(body.order_type) : undefined;
    const nextFileStatus = body.file_status !== undefined ? String(body.file_status) : undefined;
    const nextSpecSummary = body.spec_summary !== undefined ? String(body.spec_summary) : undefined;

    const updated = await storeRepo.updateOrder(code, {
      status: body.status ? asStatus(String(body.status)) : undefined,
      paid: typeof body.paid === 'boolean' ? body.paid : undefined,
      payment_status: body.payment_status as PaymentReviewStatus | undefined,
      price:
        body.price !== undefined
          ? body.price === null || body.price === ''
            ? null
            : Math.round(body.price)
          : undefined,
      admin_note: body.admin_note !== undefined ? String(body.admin_note) : undefined,
      deadline_at:
        body.deadline_at !== undefined
          ? body.deadline_at
            ? String(body.deadline_at)
            : null
          : undefined,
      production_tasks: nextProductionTasks,
      qc: nextQc,
      workflow: nextWorkflow,
      order_type: nextOrderType as any,
      file_status: nextFileStatus as any,
      spec_summary: nextSpecSummary,
      priority: body.priority !== undefined ? (String(body.priority) === 'urgent' ? 'urgent' : 'normal') : undefined,
      customer_notified_at: body.customer_notified === true ? new Date().toISOString() : undefined,
      customer_notified_by: body.customer_notified === true ? auth.actor : undefined,
    });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    if (statusChanges) {
      await storeRepo.addAudit(
        auth.actor,
        'ORDER_STATUS_CHANGED',
        code,
        `${existing.status} -> ${updated.status}`,
      );
    }
    if (existing.price !== updated.price) {
      await storeRepo.addAudit(
        auth.actor,
        'ORDER_PRICE_CHANGED',
        code,
        `${existing.price ?? 'kosong'} -> ${updated.price ?? 'kosong'}`,
      );
    }
    if (existing.paid !== updated.paid || existing.payment_status !== updated.payment_status) {
      await storeRepo.addAudit(
        auth.actor,
        'ORDER_PAYMENT_CHANGED',
        code,
        `paid=${String(existing.paid)}->${String(updated.paid)}, payment_status=${existing.payment_status}->${updated.payment_status}`,
      );
    }
    if ((existing.deadline_at ?? null) !== (updated.deadline_at ?? null)) {
      await storeRepo.addAudit(
        auth.actor,
        'ORDER_DEADLINE_CHANGED',
        code,
        `${existing.deadline_at ?? 'kosong'} -> ${updated.deadline_at ?? 'kosong'}`,
      );
    }
    if ((existing.priority ?? 'normal') !== (updated.priority ?? 'normal')) {
      await storeRepo.addAudit(
        auth.actor,
        'ORDER_PRIORITY_CHANGED',
        code,
        `${existing.priority ?? 'normal'} -> ${updated.priority ?? 'normal'}`,
      );
    }
    await storeRepo.addAudit(
      auth.actor,
      'ORDER_UPDATED',
      code,
      `status=${updated.status}, paid=${String(updated.paid)}, checklist=${updated.production_tasks?.length ?? 0}, qc=${updated.qc.status}, desain=${updated.workflow.design_stage}`,
    );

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

    if (updated.status !== existing.status || updated.paid !== existing.paid) {
      const meta = STATUS_META[updated.status];
      const note = updated.admin_note?.trim();
      const body =
        updated.status !== existing.status
          ? `Status sekarang: ${meta.label}.${note ? ` Catatan studio: ${note.slice(0, 140)}` : ''}`
          : `Pembayaran pesanan ${updated.code} sudah terverifikasi.`;
      await notifyCustomer(updated.wa, {
        title: `Pesanan ${updated.code}`,
        body,
        url: `/lacak/${updated.code}`,
        tag: `status-${updated.code}`,
        data: { kind: 'order-status', orderCode: updated.code, status: updated.status },
      });
    }

    res.json({ order: updated });
  });

  // Tinjau permintaan pembatalan pesanan: setujui (status batal) atau tolak.
  app.patch('/api/admin/orders/:code/cancel-request', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'order:review');
    if (!auth) return;
    const code = normalizeCode(String(req.params.code ?? ''));
    const action = String(req.body?.action ?? '');
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ error: 'Aksi pembatalan tidak valid.' });
    }
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (!existing.cancel_requested_at) {
      return res.status(409).json({ error: 'Pesanan ini tidak memiliki permintaan pembatalan aktif.' });
    }

    const order = await storeRepo.resolveCancelRequest(code, action);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(
      auth.actor,
      action === 'approve' ? 'CANCEL_APPROVED' : 'CANCEL_REJECTED',
      code,
      action === 'approve' ? 'Pembatalan disetujui' : 'Permintaan pembatalan ditolak',
    );

    const env = getEnv();
    if (env.waConfigured) {
      const msg =
        action === 'approve'
          ? `Halo ${order.name}, pesanan ${order.code} (${order.service_label}) telah dibatalkan. Jika ada pembayaran yang masuk, admin studio akan menghubungi Anda untuk pengembalian dana.`
          : `Halo ${order.name}, permintaan pembatalan pesanan ${order.code} belum dapat disetujui. Pesanan tetap diproses. Hubungi admin studio bila perlu penyesuaian.`;
      const wa = await sendWhatsAppMessage(order.wa, msg);
      await storeRepo.enqueueWaOutbox(order.wa, msg, `cancel-${action}-${order.code}-${Date.now()}`, wa.ok, wa.error);
    }

    await notifyCustomer(order.wa, {
      title:
        action === 'approve'
          ? `Pesanan ${order.code} dibatalkan`
          : `Pembatalan ${order.code} ditolak`,
      body:
        action === 'approve'
          ? 'Pesanan telah dibatalkan. Studio akan menghubungi Anda bila ada dana yang perlu dikembalikan.'
          : 'Permintaan pembatalan belum disetujui dan pesanan tetap diproses.',
      url: `/lacak/${order.code}`,
      tag: `cancel-${order.code}`,
      data: { kind: 'cancel-decision', orderCode: order.code, action },
    });

    res.json({ order });
  });

  // Action endpoints (Phase 1/2): allow role-scoped updates without opening full PATCH /orders/:code.
  app.patch('/api/admin/orders/:code/production', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'production:update');
    if (!auth) return;
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    const body = req.body ?? {};
    let nextProductionTasks = existing.production_tasks ?? [];
    if (body.production_tasks !== undefined) {
      const sanitized = sanitizeProductionTasks(body.production_tasks, existing.production_tasks ?? []);
      if (!sanitized) return res.status(400).json({ error: 'Checklist produksi tidak valid.' });
      nextProductionTasks = sanitized;
    }
    const requestedStatus = body.status ? asStatus(String(body.status)) : undefined;
    if (requestedStatus && !['menunggu', 'dikerjakan', 'revisi'].includes(requestedStatus)) {
      return res.status(400).json({ error: 'Produksi hanya dapat mengubah status ke menunggu/dikerjakan/revisi.' });
    }
    if (requestedStatus && requestedStatus !== existing.status) {
      // Endpoint produksi tidak boleh menjadi pintu belakang untuk melewati
      // transisi status atau gerbang pembayaran yang ditegakkan di PATCH utama.
      if (!canTransition(existing.status, requestedStatus)) {
        return res.status(400).json({
          error: `Transisi dari ${existing.status} ke ${requestedStatus} tidak valid.`,
        });
      }
      if (requestedStatus === 'dikerjakan') {
        const paymentBlocker = blokirMulaiProduksi(existing);
        if (paymentBlocker) return res.status(409).json({ error: paymentBlocker });
      }
    }
    const updated = await storeRepo.updateOrder(code, {
      production_tasks: nextProductionTasks,
      ...(requestedStatus ? { status: requestedStatus } : {}),
    });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'ORDER_PRODUCTION_UPDATED', code, `checklist=${updated.production_tasks?.length ?? 0}${requestedStatus ? ` status=${requestedStatus}` : ''}`);
    res.json({ order: updated });
  });

  app.patch('/api/admin/orders/:code/qc', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'qc:manage');
    if (!auth) return;
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    const currentQc = normalizeQcRecord(existing.qc);
    const parsed = sanitizeQcPatch(req.body?.qc ?? req.body ?? {}, currentQc, Date.now(), code);
    if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
    const qcEditBlocker = blokirPerubahanQc(existing, parsed);
    if (qcEditBlocker) return res.status(409).json({ error: qcEditBlocker });
    const updated = await storeRepo.updateOrder(code, { qc: parsed });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'ORDER_QC_UPDATED', code, `qc=${updated.qc.status}${(updated.qc.rework_tasks?.length ?? 0) > 0 ? ` tugas_rework=${updated.qc.rework_tasks!.length}` : ''}`);
    res.json({ order: updated });
  });

  app.patch('/api/admin/orders/:code/pickup', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'pickup:manage');
    if (!auth) return;
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (existing.status === 'batal') {
      return res.status(409).json({ error: 'Pesanan dibatalkan tidak bisa diserahkan.' });
    }
    const total = existing.qty != null && existing.qty > 0 ? existing.qty : 1;
    const result = applyPickup(
      existing.pickup,
      req.body?.qty,
      total,
      auth.actor,
      req.body?.note,
    );
    if (typeof result === 'string') return res.status(400).json({ error: result });
    const updated = await storeRepo.updateOrder(code, { pickup: result });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(
      auth.actor,
      'ORDER_PICKUP',
      code,
      `diserahkan=${result.handed}/${total}`,
    );
    res.json({ order: updated, pickup: updated.pickup });
  });

  app.patch('/api/admin/orders/:code/field', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'field:update');
    if (!auth) return;
    const parsedBody = adminFieldPatchRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'Data tugas lapangan tidak valid.' });
    }
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    const parsed = sanitizeWorkflowPatch({ field: parsedBody.data.field }, existing.workflow, auth.actor, code);
    if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
    const updated = await storeRepo.updateOrder(code, { workflow: parsed });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(
      auth.actor,
      'ORDER_FIELD_UPDATED',
      code,
      `status_lapangan=${updated.workflow.field.status}`,
    );
    res.json({ order: updated });
  });

  app.patch('/api/admin/orders/:code/design', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'design:final_check');
    if (!auth) return;
    const code = normalizeCode(req.params.code);
    const existing = await storeRepo.getOrderByCode(code);
    if (!existing) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    const rawWorkflow =
      req.body?.workflow && typeof req.body.workflow === 'object' && !Array.isArray(req.body.workflow)
        ? (req.body.workflow as Record<string, unknown>)
        : {};
    const safeWorkflow = rolesHavePermission(auth.roles, 'field:update')
      ? rawWorkflow
      : Object.fromEntries(Object.entries(rawWorkflow).filter(([key]) => key !== 'field'));
    const parsed = sanitizeWorkflowPatch(safeWorkflow, existing.workflow, auth.actor, code);
    if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
    const updated = await storeRepo.updateOrder(code, { workflow: parsed });
    if (!updated) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'ORDER_DESIGN_UPDATED', code, `desain=${updated.workflow.design_stage}`);
    res.json({ order: updated });
  });

  // Admin bulk order action
  app.post('/api/admin/orders/bulk', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'order:review');
    if (!auth) return;
    const { codes, status, paid } = req.body ?? {};
    if (!Array.isArray(codes) || codes.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal satu pesanan.' });
    }
    if (codes.length > 100) {
      return res.status(400).json({ error: 'Maksimal 100 pesanan per aksi massal.' });
    }
    const requestedStatus = status ? asStatus(String(status)) : undefined;
    if (requestedStatus === 'dikerjakan' || requestedStatus === 'selesai') {
      // Gate pembayaran (aturan uang): tidak bisa di-force/bulk. Hormati paid efektif dari body.
      const effectivePaidForBulk = typeof paid === 'boolean' ? paid : undefined;
      for (const raw of codes.map(String)) {
        const code = normalizeCode(raw);
        const order = await storeRepo.getOrderByCode(code);
        if (!order) continue;
        const effectivePaidOrder =
          effectivePaidForBulk === true ? { ...order, paid: true } : order;
        if (blokirMulaiProduksi(effectivePaidOrder)) {
          return res.status(409).json({ error: `Pesanan ${code}: pembayaran belum terkonfirmasi.` });
        }
      }
    }
    if (requestedStatus === 'selesai') {
      // Aksi massal tidak boleh melewati gerbang proof & QC yang berlaku di update satuan.
      for (const raw of codes.map(String)) {
        const code = normalizeCode(raw);
        const order = await storeRepo.getOrderByCode(code);
        if (!order) continue;
        const [latestProof] = await storeRepo.getOrderProofs(code, 1);
        const completionBlocker = blokirPenyelesaianSpk(order, {
          proofStatus: latestProof?.status,
        });
        if (completionBlocker) {
          return res.status(409).json({ error: `Pesanan ${code}: ${completionBlocker}` });
        }
      }
    }
    const updated = await storeRepo.bulkUpdateOrders(codes.map(String), {
      status: requestedStatus,
      paid: typeof paid === 'boolean' ? paid : undefined,
    });
    await storeRepo.addAudit(auth.actor, 'ORDER_BULK_UPDATE', `${updated} pesanan`, `status=${status || '-'}, paid=${String(paid)}`);
    res.json({ updated });
  });

  // Admin delete order
  app.delete('/api/admin/orders/:code', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'order:review');
    if (!auth) return;
    const code = normalizeCode(req.params.code);
    const ok = await storeRepo.deleteOrder(code);
    if (!ok) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'ORDER_DELETED', code, 'Pesanan dihapus');
    res.json({ ok: true });
  });

  // Audit konfigurasi harga: temuan dihitung ulang dari data layanan terbaru.
  app.get('/api/admin/pricing-audit', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const services = await storeRepo.getServices(true);
    const warnings = auditServicePricing(services);
    res.json(summarizePricingAudit(warnings, services.length));
  });

  // Admin services CRUD
  app.post('/api/admin/services', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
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
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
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
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    await storeRepo.deleteService(req.params.id);
    await storeRepo.addAudit(auth.actor, 'SERVICE_DELETED', req.params.id, 'Layanan dinonaktifkan/dihapus');
    res.json({ ok: true });
  });

  // Admin promos CRUD
  app.post('/api/admin/promos', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const body = req.body ?? {};
    const code = String(body.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) return res.status(400).json({ error: 'Kode promo minimal 3 karakter.' });
    const promoType = body.type === 'fixed' ? 'fixed' : 'percent';
    const promoValue = Math.max(1, Number(body.value ?? 10));
    if (promoType === 'percent' && promoValue > 100) {
      return res.status(400).json({ error: 'Diskon persen maksimal 100%.' });
    }
    if (promoType === 'percent' && !auth.roles.includes('OWNER')) {
      const maxCfg = await configRepo.resolveValue('billing.max_discount_percent_admin').catch(() => null);
      const maxPct = Number(maxCfg?.value);
      const cap = Number.isFinite(maxPct) && maxPct >= 0 ? maxPct : 15;
      if (promoValue > cap) {
        return res.status(403).json({
          error: `Diskon admin (${promoValue}%) melebihi batas kebijakan Control Center (${cap}%). Minta persetujuan OWNER.`,
        });
      }
    }
    try {
      const promo = await storeRepo.createPromo({
        code,
        description: String(body.description ?? '').trim() || `Potongan kode ${code}`,
        type: promoType,
        value: promoValue,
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
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const promo = await storeRepo.updatePromoActive(req.params.id, Boolean(req.body?.active));
    if (!promo) return res.status(404).json({ error: 'Promo tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'PROMO_UPDATED', promo.code, `aktif=${String(promo.active)}`);
    res.json({ promo });
  });

  app.delete('/api/admin/promos/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    await storeRepo.deletePromo(req.params.id);
    await storeRepo.addAudit(auth.actor, 'PROMO_DELETED', req.params.id, 'Promo dihapus');
    res.json({ ok: true });
  });

  // Admin reviews moderation
  app.patch('/api/admin/reviews/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'reviews:manage');
    if (!auth) return;
    const review = await storeRepo.moderateReview(req.params.id, Boolean(req.body?.approved));
    if (!review) return res.status(404).json({ error: 'Ulasan tidak ditemukan.' });
    await storeRepo.addAudit(auth.actor, 'REVIEW_MODERATED', review.name, `tampil=${String(review.approved)}`);
    res.json({ review });
  });

  // Balasan resmi studio untuk ulasan yang tampil di beranda.
  app.patch('/api/admin/reviews/:id/reply', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'reviews:manage');
    if (!auth) return;
    const reply = String(req.body?.reply ?? '').trim();
    if (reply.length > 1000) {
      return res.status(400).json({ error: 'Balasan maksimal 1000 karakter.' });
    }
    const review = await storeRepo.replyToReview(String(req.params.id ?? ''), reply);
    if (!review) return res.status(404).json({ error: 'Ulasan tidak ditemukan.' });
    await storeRepo.addAudit(
      auth.actor,
      reply ? 'REVIEW_REPLIED' : 'REVIEW_REPLY_REMOVED',
      review.name,
      reply ? reply.slice(0, 140) : 'Balasan studio dihapus',
    );
    res.json({ review });
  });

  // Admin settings
  app.put('/api/admin/settings', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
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
  const auth = await checkAdminPermission(req, res, 'order:review');
  if (!auth) return;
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
}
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
