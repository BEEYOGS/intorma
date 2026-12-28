/**
 * Store metadata Blueprint v4 (Migrasi 0022):
 * - Multi-item order (`order_items`) & multi-SPK (`work_orders`)
 * - Custom Fields Builder (`custom_field_definitions`) — nonaktif != hapus histori
 * - Business Rules allowlist (`business_rules`) + deteksi konflik
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectRuleConflicts,
  validateRule,
  type BusinessRule,
} from '../../src/lib/rule-engine';
import { getReadyPgSql, storeRepo, type PgCompatSql } from '../store';

export interface OrderItemRecord {
  id: string;
  order_code: string;
  product_name: string;
  category: string;
  width_mm: number | null;
  height_mm: number | null;
  qty: number;
  material: string;
  finishing: string;
  unit_price: number;
  line_total: number;
  snapshot_json: Record<string, unknown>;
  created_at: string;
}

export interface WorkOrderRecord {
  id: string;
  spk_number: string;
  order_code: string;
  order_item_id: string | null;
  machine_code: string;
  assigned_operator: string;
  route_steps_json: string[];
  status:
    | 'not_released'
    | 'ready_to_schedule'
    | 'scheduled'
    | 'printing'
    | 'finishing'
    | 'qc_pending'
    | 'rework'
    | 'qc_passed'
    | 'ready_for_handover'
    | 'delivered';
  proof_version_ref: string;
  notes: string;
  due_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CustomFieldDefRecord {
  id: string;
  entity: 'order' | 'customer' | 'product' | 'employee';
  field_key: string;
  label: string;
  field_type: 'text' | 'long_text' | 'number' | 'decimal' | 'currency' | 'date' | 'boolean' | 'select' | 'multi_select';
  required: boolean;
  options_json: string[];
  active: boolean;
  created_by: string;
  created_at: string;
}

interface LocalV4MetaState {
  orderItems: OrderItemRecord[];
  workOrders: WorkOrderRecord[];
  customFields: CustomFieldDefRecord[];
  rules: BusinessRule[];
}

const SCRIPT_RE = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b/i;

function resolveFile(): string {
  const override = (process.env.INTORMA_DATA_DIR || '').trim();
  const dir = override ? path.resolve(override) : path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'intorma-v4-meta.json');
}

function emptyState(): LocalV4MetaState {
  return { orderItems: [], workOrders: [], customFields: [], rules: [] };
}

function readLocal(): LocalV4MetaState {
  const file = resolveFile();
  if (!fs.existsSync(file)) return emptyState();
  try {
    return { ...emptyState(), ...(JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LocalV4MetaState>) };
  } catch {
    return emptyState();
  }
}

function writeLocal(s: LocalV4MetaState): void {
  const file = resolveFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, file);
}

export async function ensureV4MetaSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists order_items (
    id text primary key,
    order_code text not null,
    product_name text not null,
    category text not null default 'print',
    width_mm integer check (width_mm is null or width_mm > 0),
    height_mm integer check (height_mm is null or height_mm > 0),
    qty integer not null default 1 check (qty >= 1),
    material text not null default '',
    finishing text not null default '',
    unit_price bigint not null default 0 check (unit_price >= 0),
    line_total bigint not null default 0 check (line_total >= 0),
    snapshot_json jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists work_orders (
    id text primary key,
    spk_number text unique not null,
    order_code text not null,
    order_item_id text references order_items(id),
    machine_code text not null default '',
    assigned_operator text not null default '',
    route_steps_json jsonb not null default '["prepress","print","finishing","qc"]'::jsonb,
    status text not null default 'not_released' check (
      status in (
        'not_released', 'ready_to_schedule', 'scheduled', 'printing',
        'finishing', 'qc_pending', 'rework', 'qc_passed', 'ready_for_handover', 'delivered'
      )
    ),
    proof_version_ref text not null default '',
    notes text not null default '',
    due_at timestamptz,
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists custom_field_definitions (
    id text primary key,
    entity text not null check (entity in ('order', 'customer', 'product', 'employee')),
    field_key text not null,
    label text not null,
    field_type text not null check (
      field_type in ('text', 'long_text', 'number', 'decimal', 'currency', 'date', 'boolean', 'select', 'multi_select')
    ),
    required boolean not null default false,
    options_json jsonb not null default '[]'::jsonb,
    active boolean not null default true,
    created_by text not null,
    created_at timestamptz not null default now(),
    unique (entity, field_key)
  )`);
  await sql.query(`create table if not exists business_rules (
    id text primary key,
    name text not null,
    domain text not null check (
      domain in ('pricing', 'order', 'billing', 'inventory', 'attendance', 'payroll', 'qc', 'notification')
    ),
    trigger text not null,
    priority integer not null default 10,
    enabled boolean not null default true,
    conditions_json jsonb not null,
    actions_json jsonb not null,
    cooldown_minutes integer not null default 0 check (cooldown_minutes >= 0 and cooldown_minutes <= 43200),
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
}

export const v4MetaRepo = {
  async getSnapshot() {
    const sql = await getReadyPgSql();
    let s: LocalV4MetaState;
    if (!sql) {
      s = readLocal();
    } else {
      await ensureV4MetaSchema(sql);
      const [items, wos, fields, rules] = await Promise.all([
        sql.query('select * from order_items order by created_at desc limit 200'),
        sql.query('select * from work_orders order by created_at desc limit 200'),
        sql.query('select * from custom_field_definitions order by entity asc, field_key asc'),
        sql.query('select * from business_rules order by priority asc, name asc'),
      ]);
      const iso = (v: unknown) => new Date(String(v ?? Date.now())).toISOString();
      s = {
        orderItems: (items as Array<Record<string, unknown>>).map((r) => ({ ...r, unit_price: Number(r.unit_price), line_total: Number(r.line_total), qty: Number(r.qty), created_at: iso(r.created_at) })) as OrderItemRecord[],
        workOrders: (wos as Array<Record<string, unknown>>).map((r) => ({ ...r, due_at: r.due_at ? iso(r.due_at) : null, created_at: iso(r.created_at), updated_at: iso(r.updated_at) })) as WorkOrderRecord[],
        customFields: (fields as Array<Record<string, unknown>>).map((r) => ({ ...r, created_at: iso(r.created_at) })) as CustomFieldDefRecord[],
        rules: (rules as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id),
          name: String(r.name),
          domain: r.domain as BusinessRule['domain'],
          trigger: String(r.trigger),
          priority: Number(r.priority),
          enabled: Boolean(r.enabled),
          conditions: r.conditions_json as BusinessRule['conditions'],
          actions: r.actions_json as BusinessRule['actions'],
          cooldownMinutes: Number(r.cooldown_minutes ?? 0),
        })),
      };
    }
    return { ...s, ruleConflicts: detectRuleConflicts(s.rules) };
  },

  async createOrderItem(input: Omit<OrderItemRecord, 'id' | 'line_total' | 'created_at'>, actor: string) {
    const rec: OrderItemRecord = {
      ...input,
      id: `oi-${crypto.randomUUID()}`,
      line_total: Math.round(input.unit_price * input.qty),
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.orderItems.unshift(rec);
      writeLocal(s);
    } else {
      await ensureV4MetaSchema(sql);
      await sql.query(
        `insert into order_items (id, order_code, product_name, category, width_mm, height_mm, qty, material, finishing, unit_price, line_total, snapshot_json)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
        [rec.id, rec.order_code, rec.product_name, rec.category, rec.width_mm, rec.height_mm, rec.qty, rec.material, rec.finishing, rec.unit_price, rec.line_total, JSON.stringify(rec.snapshot_json)],
      );
    }
    await storeRepo.addAudit(actor, 'ORDER_ITEM_CREATED', rec.order_code, `${rec.product_name} x${rec.qty}`);
    return rec;
  },

  async createWorkOrder(input: {
    orderCode: string; orderItemId?: string | null; machineCode: string;
    assignedOperator?: string; routeSteps?: string[]; proofVersionRef?: string; notes?: string; actor: string;
  }) {
    const now = new Date().toISOString();
    const spkNumber = `SPK-${input.orderCode.replace(/^INT-/, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const rec: WorkOrderRecord = {
      id: `wo-${crypto.randomUUID()}`,
      spk_number: spkNumber,
      order_code: input.orderCode,
      order_item_id: input.orderItemId ?? null,
      machine_code: input.machineCode,
      assigned_operator: input.assignedOperator ?? '',
      route_steps_json: input.routeSteps?.length ? input.routeSteps : ['prepress', 'print', 'finishing', 'qc'],
      status: 'not_released',
      proof_version_ref: input.proofVersionRef ?? '',
      notes: input.notes ?? '',
      due_at: null,
      created_by: input.actor,
      created_at: now,
      updated_at: now,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.workOrders.unshift(rec);
      writeLocal(s);
    } else {
      await ensureV4MetaSchema(sql);
      await sql.query(
        `insert into work_orders (id, spk_number, order_code, order_item_id, machine_code, assigned_operator, route_steps_json, status, proof_version_ref, notes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,'not_released',$8,$9,$10)`,
        [rec.id, rec.spk_number, rec.order_code, rec.order_item_id, rec.machine_code, rec.assigned_operator, JSON.stringify(rec.route_steps_json), rec.proof_version_ref, rec.notes, rec.created_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'WORK_ORDER_CREATED', rec.order_code, `${rec.spk_number} (${rec.machine_code})`);
    return rec;
  },

  async createCustomField(input: Omit<CustomFieldDefRecord, 'id' | 'active' | 'created_by' | 'created_at'>, actor: string) {
    if (SCRIPT_RE.test(input.label) || SCRIPT_RE.test(input.field_key)) {
      return { ok: false as const, status: 400, error: 'Custom field mengandung pola skrip berbahaya yang ditolak.' };
    }
    if (!/^[a-z][a-z0-9_]{1,48}$/.test(input.field_key)) {
      return { ok: false as const, status: 400, error: 'field_key harus huruf kecil, angka, atau underscore (contoh: lokasi_pasang).' };
    }
    const rec: CustomFieldDefRecord = {
      ...input,
      id: `cf-${crypto.randomUUID()}`,
      active: true,
      created_by: actor,
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      if (s.customFields.some((f) => f.entity === rec.entity && f.field_key === rec.field_key)) {
        return { ok: false as const, status: 409, error: 'field_key sudah terdaftar pada entity ini.' };
      }
      s.customFields.push(rec);
      writeLocal(s);
    } else {
      await ensureV4MetaSchema(sql);
      await sql.query(
        `insert into custom_field_definitions (id, entity, field_key, label, field_type, required, options_json, active, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,true,$8)`,
        [rec.id, rec.entity, rec.field_key, rec.label, rec.field_type, rec.required, JSON.stringify(rec.options_json), rec.created_by],
      );
    }
    await storeRepo.addAudit(actor, 'CUSTOM_FIELD_CREATED', `${rec.entity}.${rec.field_key}`, rec.label);
    return { ok: true as const, field: rec };
  },

  async createRule(rule: BusinessRule, actor: string) {
    const check = validateRule(rule);
    if (!check.ok) return { ok: false as const, status: 400, error: check.error };
    const snap = await this.getSnapshot();
    const conflicts = detectRuleConflicts([...snap.rules, rule]);
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.rules.push(rule);
      writeLocal(s);
    } else {
      await ensureV4MetaSchema(sql);
      await sql.query(
        `insert into business_rules (id, name, domain, trigger, priority, enabled, conditions_json, actions_json, cooldown_minutes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10)`,
        [rule.id, rule.name, rule.domain, rule.trigger, rule.priority, rule.enabled, JSON.stringify(rule.conditions), JSON.stringify(rule.actions), rule.cooldownMinutes ?? 0, actor],
      );
    }
    await storeRepo.addAudit(actor, 'BUSINESS_RULE_CREATED', rule.id, `${rule.domain}:${rule.trigger}`);
    return { ok: true as const, rule, conflicts };
  },
};
