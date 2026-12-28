/**
 * Express routes Gelombang 3 Blueprint v4:
 * - Kas, tutup kas harian, job costing per order
 * - Aset mesin & tiket maintenance
 * - Reservasi stok per SPK
 * - Training & asesmen kompetensi L0-L4
 */
import express from 'express';
import { z } from 'zod';
import { checkAdminAnyPermission, checkAdminPermission } from '../lib/middleware';
import { opsExtRepo } from '../lib/ops-ext-store';
import { normalizeCode } from '../../src/lib/format';

const cashAccountSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(100),
  accountType: z.enum(['cash', 'petty_cash', 'bank', 'gateway']),
  openingBalance: z.number().int().min(0).max(100_000_000_000),
});

const cashTxSchema = z.object({
  accountId: z.string().trim().min(2).max(80),
  txType: z.enum(['in', 'out']),
  category: z.string().trim().min(2).max(80),
  amount: z.number().int().positive().max(100_000_000_000),
  orderCode: z.string().trim().max(40).optional(),
  counterparty: z.string().trim().max(120).optional(),
  proofRef: z.string().trim().max(300).optional(),
  note: z.string().trim().max(400).optional(),
});

const cashCloseSchema = z.object({
  accountId: z.string().trim().min(2).max(80),
  closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  countedBalance: z.number().int().min(0).max(100_000_000_000),
  varianceNote: z.string().trim().max(400).optional().default(''),
});

const jobCostSchema = z.object({
  orderCode: z.string().trim().min(4).max(40),
  costType: z.enum(['material', 'ink', 'machine', 'labor', 'finishing', 'packaging', 'rework', 'overhead']),
  amount: z.number().int().min(0).max(100_000_000_000),
  confidence: z.enum(['estimated', 'partial_actual', 'actual_complete']).default('estimated'),
  note: z.string().trim().max(300).optional().default(''),
});

const assetSchema = z.object({
  assetCode: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  machineType: z.string().trim().max(60).default('printer'),
  brandModel: z.string().trim().max(120).optional().default(''),
  location: z.string().trim().max(80).optional().default('Utama'),
  hourlyRate: z.number().int().min(0).max(100_000_000).default(0),
});

const ticketSchema = z.object({
  assetId: z.string().trim().min(2).max(80),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  symptom: z.string().trim().min(4).max(500),
  downtimeStart: z.string().trim().max(60).nullable().optional(),
  downtimeEnd: z.string().trim().max(60).nullable().optional(),
});

const reservationSchema = z.object({
  orderCode: z.string().trim().min(4).max(40),
  inventoryItemId: z.string().trim().min(1).max(80),
  qty: z.number().positive().max(1_000_000),
  note: z.string().trim().max(300).optional().default(''),
});

const reservationStatusSchema = z.object({
  status: z.enum(['consumed', 'released']),
});

const trainingSchema = z.object({
  code: z.string().trim().min(2).max(32),
  title: z.string().trim().min(3).max(120),
  department: z.string().trim().max(60).default('Produksi'),
  duration_hours: z.number().int().min(1).max(500).default(4),
  target_level: z.enum(['L1', 'L2', 'L3', 'L4']).default('L2'),
  mentor: z.string().trim().max(100).optional().default(''),
});

const competencySchema = z.object({
  employee_id: z.string().trim().min(2).max(80),
  competency_name: z.string().trim().min(2).max(120),
  machine_or_area: z.string().trim().max(100).optional().default(''),
  level: z.enum(['L0', 'L1', 'L2', 'L3', 'L4']),
  evidence_note: z.string().trim().max(400).optional().default(''),
  expires_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
});

export function mountOpsExtRoutes(app: express.Express): void {
  app.get('/api/admin/ops-ext', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'dashboard:all', 'inventory:manage']);
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await opsExtRepo.getSnapshot());
  });

  app.post('/api/admin/ops-ext/cash/accounts', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'payment:confirm']);
    if (!auth) return;
    const parsed = cashAccountSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Akun kas tidak valid.' });
    res.status(201).json({ account: await opsExtRepo.createCashAccount(parsed.data, auth.actor) });
  });

  app.post('/api/admin/ops-ext/cash/transactions', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'payment:confirm']);
    if (!auth) return;
    const parsed = cashTxSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Transaksi kas tidak valid.' });
    const r = await opsExtRepo.recordCashTransaction({ ...parsed.data, actor: auth.actor });
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });

  app.post('/api/admin/ops-ext/cash/close', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'payment:confirm']);
    if (!auth) return;
    const parsed = cashCloseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data tutup kas tidak valid.' });
    const r = await opsExtRepo.closeDailyCash({ ...parsed.data, actor: auth.actor });
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });

  app.post('/api/admin/ops-ext/job-costs', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'payment:confirm']);
    if (!auth) return;
    const parsed = jobCostSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Biaya pekerjaan tidak valid.' });
    res.status(201).json(await opsExtRepo.addJobCost({ ...parsed.data, orderCode: normalizeCode(parsed.data.orderCode), actor: auth.actor }));
  });

  app.post('/api/admin/ops-ext/assets', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'production:update']);
    if (!auth) return;
    const parsed = assetSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data aset tidak valid.' });
    res.status(201).json({ asset: await opsExtRepo.createAsset(parsed.data, auth.actor) });
  });

  app.post('/api/admin/ops-ext/maintenance', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'production:update']);
    if (!auth) return;
    const parsed = ticketSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Tiket maintenance tidak valid.' });
    const r = await opsExtRepo.createMaintenanceTicket({ ...parsed.data, actor: auth.actor });
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });

  app.post('/api/admin/ops-ext/reservations', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const parsed = reservationSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Reservasi stok tidak valid.' });
    const r = await opsExtRepo.reserveStock({ ...parsed.data, orderCode: normalizeCode(parsed.data.orderCode), actor: auth.actor });
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });

  app.patch('/api/admin/ops-ext/reservations/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'inventory:manage');
    if (!auth) return;
    const parsed = reservationStatusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Status reservasi tidak valid.' });
    const r = await opsExtRepo.setReservationStatus(String(req.params.id), parsed.data.status, auth.actor);
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  app.post('/api/admin/ops-ext/training', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = trainingSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Program training tidak valid.' });
    res.status(201).json({ program: await opsExtRepo.createTrainingProgram(parsed.data, auth.actor) });
  });

  app.post('/api/admin/ops-ext/competencies', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = competencySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Asesmen kompetensi tidak valid.' });
    res.status(201).json({ competency: await opsExtRepo.recordCompetencyAssessment(parsed.data, auth.actor) });
  });
}
