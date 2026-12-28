/**
 * Extended Ops Store (Blueprint v4 Gelombang 3):
 * - Kas, pengeluaran/reimbursement, tutup kas harian, dan job costing per order
 * - Aset mesin, tiket maintenance & downtime scheduling guard
 * - Reservasi stok per SPK (available = physical - reserved)
 * - Training program & asesmen kompetensi L0-L4
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getReadyPgSql, storeRepo, type PgCompatSql } from '../store';

export interface CashAccountRecord {
  id: string;
  code: string;
  name: string;
  account_type: 'cash' | 'petty_cash' | 'bank' | 'gateway';
  opening_balance: number;
  active: boolean;
  created_at: string;
}

export interface CashTransactionRecord {
  id: string;
  account_id: string;
  tx_type: 'in' | 'out';
  category: string;
  amount: number;
  order_code: string;
  counterparty: string;
  proof_ref: string;
  note: string;
  actor: string;
  tx_date: string;
  created_at: string;
}

export interface ExpenseRequestRecord {
  id: string;
  category: string;
  amount: number;
  description: string;
  proof_ref: string;
  is_reimbursement: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  requested_by: string;
  approved_by: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface CashClosingRecord {
  id: string;
  account_id: string;
  closing_date: string;
  expected_balance: number;
  counted_balance: number;
  variance: number;
  variance_note: string;
  closed_by: string;
  approved_by: string | null;
  created_at: string;
}

export type JobCostType = 'material' | 'ink' | 'machine' | 'labor' | 'finishing' | 'packaging' | 'rework' | 'overhead';
export type JobCostConfidence = 'estimated' | 'partial_actual' | 'actual_complete';

export interface JobCostEntryRecord {
  id: string;
  order_code: string;
  cost_type: JobCostType;
  amount: number;
  confidence: JobCostConfidence;
  note: string;
  actor: string;
  created_at: string;
}

export type AssetStatus = 'active' | 'idle' | 'maintenance' | 'broken' | 'retired';

export interface AssetRecord {
  id: string;
  asset_code: string;
  name: string;
  machine_type: string;
  brand_model: string;
  location: string;
  status: AssetStatus;
  hourly_rate: number;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceTicketRecord {
  id: string;
  asset_id: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  symptom: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  downtime_start: string | null;
  downtime_end: string | null;
  cost: number;
  root_cause: string;
  resolution_note: string;
  reported_by: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockReservationRecord {
  id: string;
  order_code: string;
  inventory_item_id: string;
  item_name: string;
  reserved_qty: number;
  status: 'reserved' | 'consumed' | 'released';
  note: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TrainingProgramRecord {
  id: string;
  code: string;
  title: string;
  department: string;
  duration_hours: number;
  target_level: 'L1' | 'L2' | 'L3' | 'L4';
  mentor: string;
  active: boolean;
  created_at: string;
}

export interface EmployeeCompetencyRecord {
  id: string;
  employee_id: string;
  competency_name: string;
  machine_or_area: string;
  level: 'L0' | 'L1' | 'L2' | 'L3' | 'L4';
  assessed_by: string;
  assessed_at: string;
  evidence_note: string;
  expires_at: string | null;
}

interface LocalOpsExtState {
  cashAccounts: CashAccountRecord[];
  cashTransactions: CashTransactionRecord[];
  expenseRequests: ExpenseRequestRecord[];
  cashClosings: CashClosingRecord[];
  jobCostEntries: JobCostEntryRecord[];
  assets: AssetRecord[];
  maintenanceTickets: MaintenanceTicketRecord[];
  stockReservations: StockReservationRecord[];
  trainingPrograms: TrainingProgramRecord[];
  competencies: EmployeeCompetencyRecord[];
}

function resolveFile(): string {
  const override = (process.env.INTORMA_DATA_DIR || '').trim();
  const dir = override ? path.resolve(override) : path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'intorma-ops-ext.json');
}

function emptyState(): LocalOpsExtState {
  return {
    cashAccounts: [],
    cashTransactions: [],
    expenseRequests: [],
    cashClosings: [],
    jobCostEntries: [],
    assets: [],
    maintenanceTickets: [],
    stockReservations: [],
    trainingPrograms: [],
    competencies: [],
  };
}

function readLocal(): LocalOpsExtState {
  const file = resolveFile();
  if (!fs.existsSync(file)) return emptyState();
  try {
    return { ...emptyState(), ...(JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LocalOpsExtState>) };
  } catch {
    return emptyState();
  }
}

function writeLocal(state: LocalOpsExtState): void {
  const file = resolveFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

export async function ensureOpsExtSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists cash_accounts (
    id text primary key,
    code text unique not null,
    name text not null,
    account_type text not null check (account_type in ('cash', 'petty_cash', 'bank', 'gateway')),
    opening_balance bigint not null default 0,
    active boolean not null default true,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists cash_transactions (
    id text primary key,
    account_id text not null references cash_accounts(id),
    tx_type text not null check (tx_type in ('in', 'out')),
    category text not null,
    amount bigint not null check (amount > 0),
    order_code text not null default '',
    counterparty text not null default '',
    proof_ref text not null default '',
    note text not null default '',
    actor text not null,
    tx_date date not null default current_date,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists expense_requests (
    id text primary key,
    category text not null,
    amount bigint not null check (amount > 0),
    description text not null,
    proof_ref text not null default '',
    is_reimbursement boolean not null default false,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
  await sql.query(`create table if not exists cash_closings (
    id text primary key,
    account_id text not null references cash_accounts(id),
    closing_date date not null,
    expected_balance bigint not null,
    counted_balance bigint not null,
    variance bigint not null,
    variance_note text not null default '',
    closed_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    unique (account_id, closing_date),
    constraint cash_closings_variance_note_check
      check (variance = 0 or length(btrim(variance_note)) >= 5)
  )`);
  await sql.query(`create table if not exists job_cost_entries (
    id text primary key,
    order_code text not null,
    cost_type text not null check (
      cost_type in ('material', 'ink', 'machine', 'labor', 'finishing', 'packaging', 'rework', 'overhead')
    ),
    amount bigint not null check (amount >= 0),
    confidence text not null default 'estimated' check (
      confidence in ('estimated', 'partial_actual', 'actual_complete')
    ),
    note text not null default '',
    actor text not null,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists assets (
    id text primary key,
    asset_code text unique not null,
    name text not null,
    machine_type text not null default 'printer',
    brand_model text not null default '',
    location text not null default 'Utama',
    status text not null default 'active' check (status in ('active', 'idle', 'maintenance', 'broken', 'retired')),
    hourly_rate bigint not null default 0 check (hourly_rate >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists maintenance_tickets (
    id text primary key,
    asset_id text not null references assets(id),
    priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
    symptom text not null,
    status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
    downtime_start timestamptz,
    downtime_end timestamptz,
    cost bigint not null default 0 check (cost >= 0),
    root_cause text not null default '',
    resolution_note text not null default '',
    reported_by text not null,
    resolved_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists stock_reservations (
    id text primary key,
    order_code text not null,
    inventory_item_id text not null,
    item_name text not null,
    reserved_qty numeric(12,3) not null check (reserved_qty > 0),
    status text not null default 'reserved' check (status in ('reserved', 'consumed', 'released')),
    note text not null default '',
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists training_programs (
    id text primary key,
    code text unique not null,
    title text not null,
    department text not null default 'Umum',
    duration_hours integer not null default 4 check (duration_hours >= 1),
    target_level text not null default 'L2' check (target_level in ('L1', 'L2', 'L3', 'L4')),
    mentor text not null default '',
    active boolean not null default true,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists employee_competencies (
    id text primary key,
    employee_id text not null,
    competency_name text not null,
    machine_or_area text not null default '',
    level text not null check (level in ('L0', 'L1', 'L2', 'L3', 'L4')),
    assessed_by text not null,
    assessed_at timestamptz not null default now(),
    evidence_note text not null default '',
    expires_at date
  )`);
}

function computeBalance(account: CashAccountRecord, txs: readonly CashTransactionRecord[]): number {
  let bal = account.opening_balance;
  for (const t of txs) {
    if (t.account_id !== account.id) continue;
    bal += t.tx_type === 'in' ? t.amount : -t.amount;
  }
  return bal;
}

export function isAssetAvailableForWindow(
  asset: Pick<AssetRecord, 'id' | 'status'>,
  tickets: readonly Pick<MaintenanceTicketRecord, 'asset_id' | 'status' | 'downtime_start' | 'downtime_end'>[],
  windowStartIso: string,
  windowEndIso: string,
): { available: boolean; reason?: string } {
  if (asset.status === 'maintenance' || asset.status === 'broken' || asset.status === 'retired') {
    return { available: false, reason: `Mesin berstatus ${asset.status}; tidak boleh dijadwalkan.` };
  }
  const ws = new Date(windowStartIso).getTime();
  const we = new Date(windowEndIso).getTime();
  for (const t of tickets) {
    if (t.asset_id !== asset.id) continue;
    if (t.status === 'resolved' || t.status === 'closed') continue;
    if (!t.downtime_start) return { available: false, reason: 'Mesin memiliki tiket maintenance aktif.' };
    const ds = new Date(t.downtime_start).getTime();
    const de = t.downtime_end ? new Date(t.downtime_end).getTime() : Number.POSITIVE_INFINITY;
    if (ws < de && we > ds) {
      return { available: false, reason: 'Rentang jadwal bertabrakan dengan downtime maintenance mesin.' };
    }
  }
  return { available: true };
}

export function summarizeJobCost(entries: readonly JobCostEntryRecord[]): {
  totalCost: number;
  confidence: JobCostConfidence;
  byType: Record<string, number>;
} {
  const byType: Record<string, number> = {};
  let totalCost = 0;
  for (const e of entries) {
    totalCost += e.amount;
    byType[e.cost_type] = (byType[e.cost_type] ?? 0) + e.amount;
  }
  const hasActualMaterial = entries.some((e) => e.cost_type === 'material' && e.confidence !== 'estimated');
  const hasAllActual = entries.length > 0 && entries.every((e) => e.confidence === 'actual_complete');
  const confidence: JobCostConfidence = hasAllActual
    ? 'actual_complete'
    : hasActualMaterial
      ? 'partial_actual'
      : 'estimated';
  return { totalCost, confidence, byType };
}

export const opsExtRepo = {
  async getSnapshot() {
    const sql = await getReadyPgSql();
    let s: LocalOpsExtState;
    if (!sql) {
      s = readLocal();
    } else {
      await ensureOpsExtSchema(sql);
      const [accs, txs, exps, closings, costs, assets, tickets, resvs, progs, comps] = await Promise.all([
        sql.query('select * from cash_accounts order by code asc'),
        sql.query('select * from cash_transactions order by created_at desc limit 200'),
        sql.query('select * from expense_requests order by created_at desc limit 100'),
        sql.query('select * from cash_closings order by closing_date desc limit 60'),
        sql.query('select * from job_cost_entries order by created_at desc limit 200'),
        sql.query('select * from assets order by asset_code asc'),
        sql.query('select * from maintenance_tickets order by created_at desc limit 100'),
        sql.query('select * from stock_reservations order by created_at desc limit 200'),
        sql.query('select * from training_programs order by code asc'),
        sql.query('select * from employee_competencies order by assessed_at desc limit 200'),
      ]);
      const iso = (v: unknown) => new Date(String(v ?? Date.now())).toISOString();
      const d = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10));
      s = {
        cashAccounts: (accs as Array<Record<string, unknown>>).map((r) => ({ ...r, opening_balance: Number(r.opening_balance), created_at: iso(r.created_at) })) as CashAccountRecord[],
        cashTransactions: (txs as Array<Record<string, unknown>>).map((r) => ({ ...r, amount: Number(r.amount), tx_date: d(r.tx_date), created_at: iso(r.created_at) })) as CashTransactionRecord[],
        expenseRequests: (exps as Array<Record<string, unknown>>).map((r) => ({ ...r, amount: Number(r.amount), created_at: iso(r.created_at), decided_at: r.decided_at ? iso(r.decided_at) : null })) as ExpenseRequestRecord[],
        cashClosings: (closings as Array<Record<string, unknown>>).map((r) => ({ ...r, closing_date: d(r.closing_date), expected_balance: Number(r.expected_balance), counted_balance: Number(r.counted_balance), variance: Number(r.variance), created_at: iso(r.created_at) })) as CashClosingRecord[],
        jobCostEntries: (costs as Array<Record<string, unknown>>).map((r) => ({ ...r, amount: Number(r.amount), created_at: iso(r.created_at) })) as JobCostEntryRecord[],
        assets: (assets as Array<Record<string, unknown>>).map((r) => ({ ...r, hourly_rate: Number(r.hourly_rate), created_at: iso(r.created_at), updated_at: iso(r.updated_at) })) as AssetRecord[],
        maintenanceTickets: (tickets as Array<Record<string, unknown>>).map((r) => ({ ...r, cost: Number(r.cost), downtime_start: r.downtime_start ? iso(r.downtime_start) : null, downtime_end: r.downtime_end ? iso(r.downtime_end) : null, created_at: iso(r.created_at), updated_at: iso(r.updated_at) })) as MaintenanceTicketRecord[],
        stockReservations: (resvs as Array<Record<string, unknown>>).map((r) => ({ ...r, reserved_qty: Number(r.reserved_qty), created_at: iso(r.created_at), updated_at: iso(r.updated_at) })) as StockReservationRecord[],
        trainingPrograms: (progs as Array<Record<string, unknown>>).map((r) => ({ ...r, duration_hours: Number(r.duration_hours), created_at: iso(r.created_at) })) as TrainingProgramRecord[],
        competencies: (comps as Array<Record<string, unknown>>).map((r) => ({ ...r, assessed_at: iso(r.assessed_at), expires_at: r.expires_at ? d(r.expires_at) : null })) as EmployeeCompetencyRecord[],
      };
    }
    const accountBalances = s.cashAccounts.map((acc) => ({
      ...acc,
      currentBalance: computeBalance(acc, s.cashTransactions),
    }));
    const inventoryItems = await storeRepo.getInventoryItems();
    const stockSummary = inventoryItems.map((item) => {
      const reserved = s.stockReservations
        .filter((r) => r.inventory_item_id === item.id && r.status === 'reserved')
        .reduce((sum, r) => sum + r.reserved_qty, 0);
      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        physicalQty: item.quantity,
        reservedQty: reserved,
        availableQty: Math.max(0, item.quantity - reserved),
      };
    });
    return { ...s, accountBalances, stockSummary };
  },

  async createCashAccount(input: { code: string; name: string; accountType: CashAccountRecord['account_type']; openingBalance: number }, actor: string) {
    const rec: CashAccountRecord = {
      id: `acc-${crypto.randomUUID()}`,
      code: input.code.toUpperCase(),
      name: input.name,
      account_type: input.accountType,
      opening_balance: Math.round(input.openingBalance),
      active: true,
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.cashAccounts.push(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into cash_accounts (id, code, name, account_type, opening_balance) values ($1,$2,$3,$4,$5)`,
        [rec.id, rec.code, rec.name, rec.account_type, rec.opening_balance],
      );
    }
    await storeRepo.addAudit(actor, 'CASH_ACCOUNT_CREATED', rec.code, rec.name);
    return rec;
  },

  async recordCashTransaction(input: {
    accountId: string; txType: 'in' | 'out'; category: string; amount: number;
    orderCode?: string; counterparty?: string; proofRef?: string; note?: string; actor: string;
  }) {
    const rec: CashTransactionRecord = {
      id: `ctx-${crypto.randomUUID()}`,
      account_id: input.accountId,
      tx_type: input.txType,
      category: input.category,
      amount: Math.round(input.amount),
      order_code: input.orderCode ?? '',
      counterparty: input.counterparty ?? '',
      proof_ref: input.proofRef ?? '',
      note: input.note ?? '',
      actor: input.actor,
      tx_date: new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      if (!s.cashAccounts.some((a) => a.id === input.accountId)) {
        return { ok: false as const, status: 404, error: 'Akun kas tidak ditemukan.' };
      }
      s.cashTransactions.unshift(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into cash_transactions (id, account_id, tx_type, category, amount, order_code, counterparty, proof_ref, note, actor, tx_date)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [rec.id, rec.account_id, rec.tx_type, rec.category, rec.amount, rec.order_code, rec.counterparty, rec.proof_ref, rec.note, rec.actor, rec.tx_date],
      );
    }
    await storeRepo.addAudit(input.actor, 'CASH_TX_RECORDED', rec.account_id, `${rec.tx_type} Rp${rec.amount.toLocaleString('id-ID')} ${rec.category}`);
    return { ok: true as const, transaction: rec };
  },

  async closeDailyCash(input: { accountId: string; closingDate: string; countedBalance: number; varianceNote: string; actor: string }) {
    const snap = await this.getSnapshot();
    const acc = snap.accountBalances.find((a) => a.id === input.accountId);
    if (!acc) return { ok: false as const, status: 404, error: 'Akun kas tidak ditemukan.' };
    const expected = acc.currentBalance;
    const counted = Math.round(input.countedBalance);
    const variance = counted - expected;
    if (variance !== 0 && input.varianceNote.trim().length < 5) {
      return { ok: false as const, status: 400, error: 'Selisih kas wajib dijelaskan (minimal 5 karakter).' };
    }
    const rec: CashClosingRecord = {
      id: `cls-${crypto.randomUUID()}`,
      account_id: input.accountId,
      closing_date: input.closingDate,
      expected_balance: expected,
      counted_balance: counted,
      variance,
      variance_note: input.varianceNote.trim(),
      closed_by: input.actor,
      approved_by: null,
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.cashClosings.unshift(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into cash_closings (id, account_id, closing_date, expected_balance, counted_balance, variance, variance_note, closed_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [rec.id, rec.account_id, rec.closing_date, rec.expected_balance, rec.counted_balance, rec.variance, rec.variance_note, rec.closed_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'CASH_CLOSED', rec.account_id, `closing=${rec.closing_date} variance=${variance}`);
    return { ok: true as const, closing: rec };
  },

  async addJobCost(input: { orderCode: string; costType: JobCostType; amount: number; confidence: JobCostConfidence; note: string; actor: string }) {
    const rec: JobCostEntryRecord = {
      id: `jce-${crypto.randomUUID()}`,
      order_code: input.orderCode,
      cost_type: input.costType,
      amount: Math.round(input.amount),
      confidence: input.confidence,
      note: input.note,
      actor: input.actor,
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.jobCostEntries.unshift(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into job_cost_entries (id, order_code, cost_type, amount, confidence, note, actor) values ($1,$2,$3,$4,$5,$6,$7)`,
        [rec.id, rec.order_code, rec.cost_type, rec.amount, rec.confidence, rec.note, rec.actor],
      );
    }
    await storeRepo.addAudit(input.actor, 'JOB_COST_RECORDED', rec.order_code, `${rec.cost_type} Rp${rec.amount.toLocaleString('id-ID')}`);
    const snap = await this.getSnapshot();
    const summary = summarizeJobCost(snap.jobCostEntries.filter((e) => e.order_code === rec.order_code));
    return { entry: rec, summary };
  },

  async createAsset(input: { assetCode: string; name: string; machineType: string; brandModel: string; location: string; hourlyRate: number }, actor: string) {
    const now = new Date().toISOString();
    const rec: AssetRecord = {
      id: `ast-${crypto.randomUUID()}`,
      asset_code: input.assetCode.toUpperCase(),
      name: input.name,
      machine_type: input.machineType,
      brand_model: input.brandModel,
      location: input.location,
      status: 'active',
      hourly_rate: Math.round(input.hourlyRate),
      created_at: now,
      updated_at: now,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.assets.push(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into assets (id, asset_code, name, machine_type, brand_model, location, status, hourly_rate) values ($1,$2,$3,$4,$5,$6,'active',$7)`,
        [rec.id, rec.asset_code, rec.name, rec.machine_type, rec.brand_model, rec.location, rec.hourly_rate],
      );
    }
    await storeRepo.addAudit(actor, 'ASSET_CREATED', rec.asset_code, rec.name);
    return rec;
  },

  async createMaintenanceTicket(input: { assetId: string; priority: MaintenanceTicketRecord['priority']; symptom: string; downtimeStart?: string | null; downtimeEnd?: string | null; actor: string }) {
    const now = new Date().toISOString();
    const ticket: MaintenanceTicketRecord = {
      id: `mnt-${crypto.randomUUID()}`,
      asset_id: input.assetId,
      priority: input.priority,
      symptom: input.symptom,
      status: 'open',
      downtime_start: input.downtimeStart ?? now,
      downtime_end: input.downtimeEnd ?? null,
      cost: 0,
      root_cause: '',
      resolution_note: '',
      reported_by: input.actor,
      resolved_by: null,
      created_at: now,
      updated_at: now,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      const asset = s.assets.find((a) => a.id === input.assetId);
      if (!asset) return { ok: false as const, status: 404, error: 'Aset mesin tidak ditemukan.' };
      asset.status = input.priority === 'critical' ? 'broken' : 'maintenance';
      asset.updated_at = now;
      s.maintenanceTickets.unshift(ticket);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.transaction(async (tx) => {
        await tx.query(
          `insert into maintenance_tickets (id, asset_id, priority, symptom, status, downtime_start, downtime_end, reported_by)
           values ($1,$2,$3,$4,'open',$5,$6,$7)`,
          [ticket.id, ticket.asset_id, ticket.priority, ticket.symptom, ticket.downtime_start, ticket.downtime_end, ticket.reported_by],
        );
        await tx.query(
          `update assets set status = $2, updated_at = $3 where id = $1`,
          [input.assetId, input.priority === 'critical' ? 'broken' : 'maintenance', now],
        );
      });
    }
    await storeRepo.addAudit(input.actor, 'MAINTENANCE_TICKET_OPENED', input.assetId, ticket.symptom);
    return { ok: true as const, ticket };
  },

  async reserveStock(input: { orderCode: string; inventoryItemId: string; qty: number; note: string; actor: string }) {
    const items = await storeRepo.getInventoryItems();
    const item = items.find((i) => i.id === input.inventoryItemId);
    if (!item || !item.active) return { ok: false as const, status: 404, error: 'Bahan inventaris tidak ditemukan atau diarsipkan.' };

    const snap = await this.getSnapshot();
    const reserved = snap.stockReservations
      .filter((r) => r.inventory_item_id === item.id && r.status === 'reserved')
      .reduce((sum, r) => sum + r.reserved_qty, 0);
    const available = item.quantity - reserved;
    if (input.qty > available) {
      return {
        ok: false as const,
        status: 409,
        error: `Stok tersedia tidak cukup (${available} ${item.unit} tersedia dari ${item.quantity} fisik − ${reserved} direservasi).`,
      };
    }

    const now = new Date().toISOString();
    const rec: StockReservationRecord = {
      id: `rsv-${crypto.randomUUID()}`,
      order_code: input.orderCode,
      inventory_item_id: item.id,
      item_name: item.name,
      reserved_qty: input.qty,
      status: 'reserved',
      note: input.note,
      created_by: input.actor,
      created_at: now,
      updated_at: now,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.stockReservations.unshift(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into stock_reservations (id, order_code, inventory_item_id, item_name, reserved_qty, status, note, created_by)
         values ($1,$2,$3,$4,$5,'reserved',$6,$7)`,
        [rec.id, rec.order_code, rec.inventory_item_id, rec.item_name, rec.reserved_qty, rec.note, rec.created_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'STOCK_RESERVED', input.orderCode, `${input.qty} ${item.unit} ${item.name}`);
    return { ok: true as const, reservation: rec };
  },

  async setReservationStatus(id: string, status: 'consumed' | 'released', actor: string) {
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      const row = s.stockReservations.find((r) => r.id === id);
      if (!row) return { ok: false as const, status: 404, error: 'Reservasi tidak ditemukan.' };
      row.status = status;
      row.updated_at = now;
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(`update stock_reservations set status = $2, updated_at = $3 where id = $1`, [id, status, now]);
    }
    await storeRepo.addAudit(actor, `STOCK_RESERVATION_${status.toUpperCase()}`, id, `status=${status}`);
    return { ok: true as const };
  },

  async createTrainingProgram(input: Omit<TrainingProgramRecord, 'id' | 'active' | 'created_at'>, actor: string) {
    const rec: TrainingProgramRecord = {
      ...input,
      id: `trn-${crypto.randomUUID()}`,
      active: true,
      created_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.trainingPrograms.push(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into training_programs (id, code, title, department, duration_hours, target_level, mentor)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [rec.id, rec.code, rec.title, rec.department, rec.duration_hours, rec.target_level, rec.mentor],
      );
    }
    await storeRepo.addAudit(actor, 'TRAINING_PROGRAM_CREATED', rec.code, rec.title);
    return rec;
  },

  async recordCompetencyAssessment(input: Omit<EmployeeCompetencyRecord, 'id' | 'assessed_by' | 'assessed_at'>, actor: string) {
    const rec: EmployeeCompetencyRecord = {
      ...input,
      id: `cmp-${crypto.randomUUID()}`,
      assessed_by: actor,
      assessed_at: new Date().toISOString(),
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocal();
      s.competencies.unshift(rec);
      writeLocal(s);
    } else {
      await ensureOpsExtSchema(sql);
      await sql.query(
        `insert into employee_competencies (id, employee_id, competency_name, machine_or_area, level, assessed_by, evidence_note, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [rec.id, rec.employee_id, rec.competency_name, rec.machine_or_area, rec.level, rec.assessed_by, rec.evidence_note, rec.expires_at],
      );
    }
    await storeRepo.addAudit(actor, 'COMPETENCY_ASSESSED', rec.employee_id, `${rec.competency_name} -> ${rec.level}`);
    return rec;
  },
};
