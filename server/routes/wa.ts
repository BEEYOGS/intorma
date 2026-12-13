/**
 * WhatsApp webhook handler + scheduled reminders cron.
 * - GET/POST /api/wa/webhook[/:secret] — callback dari Fonnte / Meta Cloud / OpenWA
 * - GET/POST /api/cron/reminders — trigger pengingat jatuh tempo & belum bayar
 */
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { logger } from '../logger';
import { drainQuietQueue } from '../gateways/quiet-queue';
import { formatStudioWhatsAppStatusUpdate } from '../../src/lib/gateway-config';
import {
  lookupWhatsAppStatus,
  sendWhatsAppMessage,
  verifyMetaSignature,
  verifyWebhookSecret,
} from '../gateways/whatsapp';
import { webhookLimiter } from '../lib/rate-limit';

export function mountWaRoutes(app: express.Express): void {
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

    // Push yang tertahan jam tenang dikirim ulang di sini: cron berjalan tiap
    // hari, dan itu satu-satunya jadwal yang dijamin ada di produksi.
    const quiet = await drainQuietQueue();

    res.json({ ok: true, reminded, waConfigured: env.waConfigured, quiet });
  };

  app.get('/api/cron/reminders', handleCronReminders);
  app.post('/api/cron/reminders', handleCronReminders);
}
