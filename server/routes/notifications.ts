/**
 * Notification center persisten. Penerima admin bersifat bersama untuk studio
 * (recipient_ref = 'studio'); penerima pelanggan diikat ke nomor WA.
 */
import express from 'express';
import { sanitizeQuietHours } from '../../src/lib/quiet-hours';
import { resolveChatCaller } from '../lib/chat-auth';
import { badRequest, forbidden, notFound, unauthorized } from '../lib/responses';
import { writeLimiter } from '../lib/rate-limit';
import { storeRepo } from '../store';

function parseLimit(raw: unknown, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(1, Math.min(50, Math.floor(value))) : fallback;
}

function isNotificationId(value: unknown): boolean {
  return /^[A-Za-z0-9_-]{3,80}$/.test(String(value ?? ''));
}

export function mountNotificationRoutes(app: express.Express): void {
  app.get('/api/notifications', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const prefs = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
    if (!prefs.in_app_enabled) {
      res.set('cache-control', 'no-store');
      return res.json({
        items: [],
        next_cursor: null,
        has_more: false,
        unread: 0,
        preferences: prefs,
      });
    }
    const page = await storeRepo.listNotifications(caller.role, caller.ref, {
      beforeId: typeof req.query.before === 'string' ? req.query.before : null,
      limit: parseLimit(req.query.limit, 20),
    });
    res.set('cache-control', 'no-store');
    res.json({ ...page, preferences: prefs });
  });

  app.get('/api/notifications/unread-count', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const prefs = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
    const total = prefs.in_app_enabled
      ? await storeRepo.getUnreadNotificationCount(caller.role, caller.ref)
      : 0;
    res.set('cache-control', 'no-store');
    res.json({ total });
  });

  app.post('/api/notifications/read-all', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const marked = await storeRepo.markAllNotificationsRead(caller.role, caller.ref);
    res.json({ ok: true, marked });
  });

  app.post('/api/notifications/:id/read', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    if (!isNotificationId(String(req.params.id))) return badRequest(res, 'ID notifikasi tidak valid.');
    const marked = await storeRepo.markNotificationRead(
      String(req.params.id),
      caller.role,
      caller.ref,
    );
    if (!marked) return notFound(res, 'Notifikasi tidak ditemukan.');
    res.json({ ok: true });
  });

  app.get('/api/notifications/preferences', async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const preferences = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
    res.set('cache-control', 'no-store');
    res.json({ preferences });
  });

  app.patch('/api/notifications/preferences', writeLimiter(), async (req, res) => {
    const caller = resolveChatCaller(req);
    if (!caller) return unauthorized(res, 'Aktifkan sesi pelanggan atau admin terlebih dahulu.');
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return badRequest(res, 'Preferensi notifikasi tidak valid.');
    }
    const current = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
    const inApp =
      typeof body.in_app_enabled === 'boolean' ? body.in_app_enabled : current.in_app_enabled;
    const push =
      typeof body.push_enabled === 'boolean' ? body.push_enabled : current.push_enabled;
    if (!inApp && !push) {
      return forbidden(
        res,
        'Minimal satu kanal notifikasi harus aktif. Anda tetap dapat mematikan push dari perangkat.',
      );
    }
    const quiet = sanitizeQuietHours(body);
    const preferences = await storeRepo.saveNotificationPreferences(caller.role, caller.ref, {
      in_app_enabled: inApp,
      push_enabled: push,
      quiet_hours_enabled:
        quiet.quiet_hours_enabled ?? current.quiet_hours_enabled,
      quiet_start: quiet.quiet_start ?? current.quiet_start,
      quiet_end: quiet.quiet_end ?? current.quiet_end,
      timezone: quiet.timezone ?? current.timezone,
    });
    res.json({ preferences });
  });
}

