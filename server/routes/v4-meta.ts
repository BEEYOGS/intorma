import express from 'express';
import { z } from 'zod';
import { checkAdminPermission } from '../lib/middleware';
import { v4MetaRepo } from '../lib/v4-meta-store';
import { normalizeCode } from '../../src/lib/format';
import type { BusinessRule } from '../../src/lib/rule-engine';

const orderItemSchema = z.object({
  order_code: z.string().trim().min(4).max(40),
  product_name: z.string().trim().min(2).max(120),
  category: z.string().trim().max(40).default('print'),
  width_mm: z.number().int().positive().nullable().optional().default(null),
  height_mm: z.number().int().positive().nullable().optional().default(null),
  qty: z.number().int().min(1).default(1),
  material: z.string().trim().max(100).optional().default(''),
  finishing: z.string().trim().max(100).optional().default(''),
  unit_price: z.number().int().min(0).default(0),
  snapshot_json: z.record(z.string(), z.unknown()).optional().default({}),
});

const workOrderSchema = z.object({
  orderCode: z.string().trim().min(4).max(40),
  orderItemId: z.string().trim().max(80).nullable().optional(),
  machineCode: z.string().trim().min(1).max(60),
  assignedOperator: z.string().trim().max(80).optional(),
  routeSteps: z.array(z.string().trim().min(2).max(40)).optional(),
  proofVersionRef: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});

const customFieldSchema = z.object({
  entity: z.enum(['order', 'customer', 'product', 'employee']),
  field_key: z.string().trim().min(2).max(50),
  label: z.string().trim().min(2).max(100),
  field_type: z.enum(['text', 'long_text', 'number', 'decimal', 'currency', 'date', 'boolean', 'select', 'multi_select']),
  required: z.boolean().optional().default(false),
  options_json: z.array(z.string().trim().max(80)).optional().default([]),
});

export function mountV4MetaRoutes(app: express.Express): void {
  app.get('/api/admin/v4', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:view');
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await v4MetaRepo.getSnapshot());
  });

  app.post('/api/admin/v4/order-items', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'order:review');
    if (!auth) return;
    const parsed = orderItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Item order tidak valid.' });
    res.status(201).json({
      item: await v4MetaRepo.createOrderItem({ ...parsed.data, order_code: normalizeCode(parsed.data.order_code) }, auth.actor),
    });
  });

  app.post('/api/admin/v4/work-orders', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'production:update');
    if (!auth) return;
    const parsed = workOrderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'SPK tidak valid.' });
    res.status(201).json({
      workOrder: await v4MetaRepo.createWorkOrder({ ...parsed.data, orderCode: normalizeCode(parsed.data.orderCode), actor: auth.actor }),
    });
  });

  app.post('/api/admin/v4/custom-fields', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:draft');
    if (!auth) return;
    const parsed = customFieldSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Custom field tidak valid.' });
    const r = await v4MetaRepo.createCustomField(parsed.data, auth.actor);
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });

  app.post('/api/admin/v4/rules', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'config:publish');
    if (!auth) return;
    const rule = req.body as BusinessRule;
    const r = await v4MetaRepo.createRule(rule, auth.actor);
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    res.status(201).json(r);
  });
}
