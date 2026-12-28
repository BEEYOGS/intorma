/**
 * Owner Control Center API routes (Express):
 * - GET  /api/admin/config
 * - POST /api/admin/config/draft
 * - POST /api/admin/config/:versionId/publish
 * - POST /api/admin/config/:versionId/rollback
 * - GET  /api/admin/config/export
 * - GET  /api/admin/config/wage-rules
 * - POST /api/admin/config/wage-rules
 */
import express from 'express';
import { z } from 'zod';
import { checkAdminPermission } from '../lib/middleware';
import { configRepo } from '../lib/config-store';

const draftSchema = z.object({
  key: z.string().trim().min(2).max(120),
  value: z.unknown(),
  companyId: z.string().trim().max(80).optional(),
  locationId: z.string().trim().max(80).optional(),
  scopeType: z.enum(['global', 'company', 'location', 'department', 'grade']).optional(),
  scopeId: z.string().trim().max(80).optional(),
  effectiveFrom: z.string().trim().max(80).optional(),
  effectiveUntil: z.string().trim().max(80).nullable().optional(),
  reason: z.string().trim().max(500).optional(),
  sourceDocument: z.string().trim().max(500).optional(),
});

const rollbackSchema = z.object({
  reason: z.string().trim().min(5, 'Alasan rollback minimal 5 karakter.').max(500),
});

const wageRuleSchema = z.object({
  id: z.string().trim().max(120).optional().default(''),
  country_code: z.string().trim().max(8).optional().default('ID'),
  province_code: z.string().trim().min(1).max(20),
  province_name: z.string().trim().min(2).max(100),
  regency_code: z.string().trim().min(1).max(20),
  regency_name: z.string().trim().min(2).max(120),
  minimum_type: z.enum(['UMP', 'UMK', 'UMSP', 'UMSK']),
  sector_code: z.string().trim().max(40).optional().default(''),
  amount: z.number().int().min(0).max(100_000_000),
  valid_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  valid_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  decree_number: z.string().trim().max(160).optional().default(''),
  source_document_url: z.string().trim().max(500).optional().default(''),
  verification_status: z.enum(['draft', 'verified', 'superseded']).default('draft'),
});

export function mountConfigRoutes(app: express.Express): void {
  app.get('/api/admin/config', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:view');
    if (!auth) return;
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined;
    const locationId = typeof req.query.locationId === 'string' ? req.query.locationId : undefined;
    const snapshot = await configRepo.getSnapshot(auth.roles, { companyId, locationId });
    res.setHeader('Cache-Control', 'no-store');
    res.json(snapshot);
  });

  app.get('/api/admin/config/export', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:view');
    if (!auth) return;
    const payload = await configRepo.exportNonSecretConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'attachment; filename="intorma-config-non-secret.json"');
    res.json(payload);
  });

  app.post('/api/admin/config/draft', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:draft');
    if (!auth) return;
    const parsed = draftSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Draft konfigurasi tidak valid.' });
    }
    const result = await configRepo.createDraft({
      ...parsed.data,
      actor: auth.actor,
      roles: auth.roles,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result);
  });

  app.post('/api/admin/config/:versionId/publish', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:publish');
    if (!auth) return;
    const result = await configRepo.publishVersion({
      versionId: String(req.params.versionId ?? ''),
      actor: auth.actor,
      roles: auth.roles,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/config/:versionId/rollback', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:rollback');
    if (!auth) return;
    const parsed = rollbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Alasan rollback tidak valid.' });
    }
    const result = await configRepo.rollbackToVersion({
      versionId: String(req.params.versionId ?? ''),
      actor: auth.actor,
      roles: auth.roles,
      reason: parsed.data.reason,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get('/api/admin/config/wage-rules', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'wage_rules:manage');
    if (!auth) return;
    const rules = await configRepo.listWageRules();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rules });
  });

  app.post('/api/admin/config/wage-rules', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'wage_rules:manage');
    if (!auth) return;
    const parsed = wageRuleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Aturan UMK/UMP tidak valid.' });
    }
    const result = await configRepo.upsertWageRule(parsed.data, auth.actor);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result);
  });
}
