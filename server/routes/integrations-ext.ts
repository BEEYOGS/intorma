/**
 * Route integrasi ERP lanjutan (`rekomendasi-api-in-torma.md` §2.3–§2.5):
 * - POST /api/integrations/email/send        (Resend transactional email)
 * - POST /api/integrations/ocr/roster        (Google Cloud Vision OCR -> draft roster)
 * - POST /api/integrations/ocr/parse-text    (Parser draft roster lokal tanpa API key)
 * - POST /api/integrations/r2/presign        (Cloudflare R2 SigV4 presigned URL)
 */
import express from 'express';
import { createR2PresignedUrl } from '../gateways/r2';
import {
  META_TEMPLATE_REGISTRY,
  buildMetaTemplatePayload,
  type MetaTemplateName,
} from '../gateways/meta-wa-templates';
import { sendResendEmail } from '../gateways/resend';
import { extractRosterWithVisionOcr, parseRosterLinesFromText } from '../gateways/vision-ocr';
import { captureSentryMessage } from '../lib/sentry';
import { checkAdminAnyPermission, checkAdminPermission } from '../lib/middleware';
import { writeLimiter } from '../lib/rate-limit';

export function mountIntegrationsExtRoutes(app: express.Express): void {
  app.post('/api/integrations/email/send', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'order:review']);
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const to = Array.isArray(body.to)
      ? body.to.map((x) => String(x ?? ''))
      : String(body.to ?? '');
    const result = await sendResendEmail({
      to,
      subject: String(body.subject ?? ''),
      text: String(body.text ?? ''),
      replyTo: typeof body.replyTo === 'string' ? body.replyTo : undefined,
    });
    if (result.unconfigured) return res.status(503).json(result);
    return res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/integrations/ocr/parse-text', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, [
      'order:review',
      'production:view_queue',
      'dashboard:all',
    ]);
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawText = String(body.text ?? '').slice(0, 30_000);
    if (!rawText.trim()) {
      return res.status(400).json({ error: 'Teks daftar nama roster wajib diisi.' });
    }
    const entries = parseRosterLinesFromText(rawText);
    return res.json({
      ok: true,
      engine: 'local-deterministic-parser',
      reviewRequired: true,
      total: entries.length,
      needsReviewCount: entries.filter((e) => e.needsReview).length,
      entries,
    });
  });

  app.post('/api/integrations/ocr/roster', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, [
      'order:review',
      'production:view_queue',
      'dashboard:all',
    ]);
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await extractRosterWithVisionOcr(String(body.imageBase64 ?? ''));
    if (result.unconfigured) return res.status(503).json(result);
    return res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/integrations/r2/presign', writeLimiter(), async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const method = String(body.method ?? 'PUT').toUpperCase() === 'GET' ? 'GET' : 'PUT';
    const result = createR2PresignedUrl({
      method,
      objectKey: String(body.objectKey ?? ''),
      expiresInSec: Number.isFinite(Number(body.expiresInSec))
        ? Number(body.expiresInSec)
        : undefined,
    });
    if (result.unconfigured) return res.status(503).json(result);
    return res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/integrations/sentry/test', writeLimiter(), async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'settings:manage');
    if (!auth) return;
    const result = await captureSentryMessage({
      message: 'in.torma Integration Center health ping',
      level: 'info',
      tags: { app: 'intorma', source: 'integration-center' },
    });
    if (result.unconfigured) return res.status(503).json(result);
    return res.status(result.ok ? 200 : 502).json(result);
  });

  app.post('/api/integrations/wa/template-preview', writeLimiter(), async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'order:review']);
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const template = String(body.template ?? '') as MetaTemplateName;
    if (!(template in META_TEMPLATE_REGISTRY)) {
      return res.status(400).json({
        error: 'Template tidak valid.',
        availableTemplates: Object.keys(META_TEMPLATE_REGISTRY),
      });
    }
    const built = buildMetaTemplatePayload({
      to: String(body.to ?? ''),
      template,
      params:
        body.params && typeof body.params === 'object'
          ? (body.params as Record<string, unknown>)
          : {},
      language: typeof body.language === 'string' ? body.language : 'id',
    });
    if (!built.ok) return res.status(400).json(built);
    return res.json(built);
  });
}
