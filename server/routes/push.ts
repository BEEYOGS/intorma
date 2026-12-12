/**
 * Endpoint langganan Web Push.
 * - Publik: kunci VAPID untuk mendaftarkan perangkat.
 * - Pelanggan: hanya nomor WA yang punya pesanan aktif.
 * - Admin: wajib bearer token admin.
 */
import express from 'express';
import { getEnv } from '../env';
import { badRequest, unauthorized } from '../lib/responses';
import { verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { writeLimiter } from '../lib/rate-limit';
import { logger } from '../logger';
import {
  deliverPush,
  getPushPublicKey,
  isPushConfigured,
  pushConfigurationError,
  type PushNotificationPayload,
} from '../gateways/push';
import { isValidCode } from '../../src/lib/format';
import { storeRepo, type PushRole, type PushSubscriptionInput } from '../store';

interface ParsedSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

function parseSubscription(raw: unknown): ParsedSubscription | null {
  const body = asRecord(raw);
  const keys = asRecord(body?.keys);
  const endpoint = String(body?.endpoint ?? '').trim();
  const p256dh = String(keys?.p256dh ?? '').trim();
  const auth = String(keys?.auth ?? '').trim();
  if (!endpoint.startsWith('https://') || endpoint.length > 2048) return null;
  if (!/^[A-Za-z0-9_-]{20,512}$/.test(p256dh)) return null;
  if (!/^[A-Za-z0-9_-]{8,256}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

interface Caller {
  role: PushRole | null;
  wa: string;
  isAdmin: boolean;
}

/** Admin lewat bearer token; pelanggan lewat sesi bertanda tangan (lalu jalur lama). */
function resolveCaller(req: express.Request): Caller {
  const isAdmin = verifyAdminHeader(req).ok;
  if (isAdmin) return { role: 'admin', wa: '', isAdmin: true };
  const wa = resolveCustomerCaller(req).wa;
  if (wa) return { role: 'customer', wa, isAdmin: false };
  return { role: null, wa: '', isAdmin: false };
}

async function customerHasOrder(wa: string): Promise<boolean> {
  if (!wa) return false;
  const orders = await storeRepo.getOrdersByWa(wa).catch(
    logger.swallow([], { msg: 'getOrdersByWa failed (push)', fields: { wa } }),
  );
  return orders.length > 0;
}

function deviceLabel(req: express.Request): string {
  return String(req.get('user-agent') ?? '').slice(0, 300);
}

function testPayload(title: string, body: string, url: string): PushNotificationPayload {
  return {
    title,
    body,
    url,
    tag: 'intorma-test',
    requireInteraction: false,
    data: { kind: 'test', url },
  };
}

export function pushRoutes(app: express.Express): void {
  app.get('/api/push/config', (req, res) => {
    const env = getEnv();
    const configured = isPushConfigured();
    res.set('cache-control', 'no-store');
    res.json({
      configured,
      publicKey: configured ? getPushPublicKey() : '',
      subjectHost: (() => {
        try {
          return new URL(env.siteUrl).hostname;
        } catch {
          return '';
        }
      })(),
      error: configured ? undefined : pushConfigurationError(),
    });
  });

  // Simpan/refresh langganan. Endpoint unik, jadi kirim ulang aman.
  app.post('/api/push/subscribe', writeLimiter(), async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller.role) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    if (!isPushConfigured()) {
      return res.status(503).json({ error: 'Notifikasi tembus belum dikonfigurasi di server.' });
    }

    const parsed = parseSubscription(req.body);
    if (!parsed) return badRequest(res, 'Data langganan notifikasi tidak valid.');

    if (caller.role === 'customer') {
      const owned = await customerHasOrder(caller.wa);
      if (!owned) return unauthorized(res, 'Nomor WhatsApp ini belum memiliki pesanan.');
    }

    const input: PushSubscriptionInput = {
      ...parsed,
      role: caller.role,
      customerWa: caller.role === 'customer' ? caller.wa : null,
      userAgent: deviceLabel(req),
    };
    const saved = await storeRepo.savePushSubscription(input);
    const total = await storeRepo.countPushSubscriptions(caller.role).catch(
      logger.swallow(0, { msg: 'countPushSubscriptions failed' }),
    );
    res.json({
      ok: true,
      role: saved.role,
      customerWa: saved.customer_wa,
      configured: true,
      total,
    });
  });

  app.delete('/api/push/subscribe', writeLimiter(), async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller.role) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const parsed = parseSubscription(req.body);
    if (!parsed) return badRequest(res, 'Data langganan notifikasi tidak valid.');
    const removed = await storeRepo.deletePushSubscription(
      parsed.endpoint,
      caller.role,
      caller.role === 'customer' ? caller.wa : null,
    );
    res.json({ ok: true, removed });
  });

  // Kirim notifikasi uji hanya ke perangkat milik pemanggil.
  app.post('/api/push/test', writeLimiter(), async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller.role) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    if (!isPushConfigured()) {
      return res.status(503).json({ error: 'Notifikasi tembus belum dikonfigurasi di server.' });
    }

    const records = await storeRepo
      .getPushSubscriptions(caller.role, caller.role === 'customer' ? caller.wa : null)
      .catch(logger.swallow([], { msg: 'getPushSubscriptions failed (test)' }));
    if (records.length === 0) {
      return res.status(409).json({ error: 'Belum ada perangkat yang berlangganan. Aktifkan dulu notifikasi ini.' });
    }

    const orderCode = caller.role === 'customer'
      ? (await storeRepo
          .getOrdersByWa(caller.wa)
          .catch(logger.swallow([], { msg: 'getOrdersByWa failed (push test)' })))[0]?.code
      : '';
    const url = caller.role === 'admin'
      ? '/admin/pesanan'
      : orderCode && isValidCode(orderCode)
        ? `/lacak/${orderCode}`
        : '/portal';

    const result = await deliverPush(
      records,
      testPayload(
        'Notifikasi tembus aktif',
        caller.role === 'admin'
          ? 'Pesanan baru akan muncul di layar perangkat ini meski aplikasi sedang ditutup.'
          : 'Kabar pesanan akan sampai ke perangkat ini meski aplikasi sedang ditutup.',
        url,
      ),
    );
    if (result.deadEndpoints?.length) {
      await Promise.all(
        result.deadEndpoints.map((endpoint) =>
          storeRepo.deletePushSubscription(endpoint).catch(() => 0),
        ),
      );
    }
    if (result.sent === 0) {
      return res.status(502).json({
        error: result.error || 'Layanan push menolak pengiriman. Coba aktifkan ulang notifikasi.',
      });
    }
    res.json({ ok: true, sent: result.sent, failed: result.failed });
  });
}
