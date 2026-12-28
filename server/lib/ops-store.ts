/**
 * Operational Repository: HR/Absensi/Payroll Periods, Billing/AR Collection, dan System Incidents.
 *
 * - Mendukung PostgreSQL (termasuk PGlite uji) dan fallback JSON lokal (`intorma-ops.json`).
 * - Attendance events bersifat append-only (koreksi disimpan di `attendance_adjustments`).
 * - Periode payroll LOCKED menolak kalkulasi/edit ulang kecuali di-reopen dengan alasan + audit.
 * - Tidak menyimpan password/token/API key atau nomor telepon mentah dalam log insiden.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { maskPhonesInText } from '../../src/lib/phone-mask';
import { computePaymentBalance } from '../../src/lib/dp-payment';
import {
  DEFAULT_SALARY_POLICY,
  assertPayrollEditable,
  calculateLegalOvertime,
  calculatePayrollItem,
  completedMonthsBetween,
  resolveMinimumWageRule,
  validateEmploymentRules,
  validateMinimumWage,
  type EmploymentType,
  type PayrollItemResult,
  type PayrollPeriodStatus,
} from '../../src/lib/payroll-engine';
import {
  summarizeAttendancePeriod,
  wibDateOf,
  type AttendanceRecap,
} from '../../src/lib/attendance-recap';
import { getReadyPgSql, storeRepo, type PgCompatSql } from '../store';
import { configRepo } from './config-store';

export interface EmployeeRecord {
  id: string;
  employee_code: string;
  full_name: string;
  phone: string;
  department: string;
  position_title: string;
  job_grade: string;
  work_location_id: string;
  regency_code: string;
  employment_type: EmploymentType;
  employment_start_date: string;
  employment_end_date: string | null;
  has_probation_flag: boolean;
  probation_months: number;
  has_written_contract: boolean;
  social_security_enrolled: boolean;
  apprenticeship_agreement_ref: string;
  apprenticeship_mentor: string;
  apprenticeship_has_allowance: boolean;
  apprenticeship_has_coverage: boolean;
  apprenticeship_duration_months: number;
  basic_salary: number;
  fixed_allowances: number;
  non_fixed_allowances: number;
  active: boolean;
  linked_username?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type AttendanceEventType = 'clock_in' | 'clock_out' | 'break_start' | 'break_end';

export interface WorkScheduleConfig {
  shiftStartTime: string;
  shiftEndTime: string;
  breakDurationMinutes: number;
  lateToleranceMinutes: number;
}

export interface AttendanceCheckResult {
  shiftStartTime: string;
  shiftEndTime: string;
  breakDurationMinutes: number;
  lateToleranceMinutes: number;
  lateMinutes: number;
  isLate: boolean;
  earlyLeaveMinutes: number;
  isEarlyLeave: boolean;
}

export interface EmployeeWorkScheduleRecord {
  employee_id: string;
  shift_start_time: string;
  shift_end_time: string;
  break_duration_minutes: number;
  late_tolerance_minutes: number;
  updated_by: string;
  updated_at: string;
}

export interface AttendanceEventRecord {
  id: string;
  employee_id: string;
  event_type: AttendanceEventType;
  event_at: string;
  source: string;
  note: string;
  recorded_by: string;
  created_at: string;
}

export interface AttendanceAdjustmentRecord {
  id: string;
  employee_id: string;
  original_event_id: string | null;
  event_type: AttendanceEventType;
  adjusted_event_at: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_by: string;
  approved_by: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface LeaveRequestRecord {
  id: string;
  employee_id: string;
  leave_type: 'annual' | 'sick' | 'permit' | 'unpaid';
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_by: string;
  approved_by: string | null;
  created_at: string;
  decided_at: string | null;
  decision_note: string;
}

export interface LeaveBalanceRecord {
  id: string;
  employee_id: string;
  year: number;
  entitlement_days: number;
  carryover_days: number;
  note: string;
  updated_by: string;
  updated_at: string;
}

export interface LeaveBalanceSummary {
  employeeId: string;
  year: number;
  entitlementDays: number;
  carryoverDays: number;
  usedDays: number;
  remainingDays: number;
}

export interface OvertimeRequestRecord {
  id: string;
  employee_id: string;
  work_date: string;
  hours: number;
  reason: string;
  worker_consented: boolean;
  status: 'PENDING' | 'APPROVED_AND_VERIFIED' | 'REJECTED';
  requested_by: string;
  approved_by: string | null;
  created_at: string;
  decided_at: string | null;
}

export const PAYROLL_ADJUSTMENT_KINDS = [
  'bonus',
  'commission',
  'other_earning',
  'adjustment_earning',
  'bpjs_employee',
  'tax',
  'loan_repayment',
  'other_deduction',
  'bpjs_employer',
  'other_employer_cost',
] as const;

export type PayrollAdjustmentKind = (typeof PAYROLL_ADJUSTMENT_KINDS)[number];

export interface PayrollAdjustmentRecord {
  id: string;
  employee_id: string;
  period_key: string;
  kind: PayrollAdjustmentKind;
  amount: number;
  note: string;
  updated_by: string;
  updated_at: string;
}

export interface SalaryRevisionRecord {
  id: string;
  employee_id: string;
  effective_date: string;
  basic_salary: number;
  fixed_allowances: number;
  non_fixed_allowances: number;
  reason: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

export interface PayrollPreviewRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  jobGrade: string;
  regencyCode: string;
  tenureMonths: number;
  minimumWageStatus: string;
  minimumWageCheckOk: boolean;
  minimumWageMessage: string;
  verificationWarning?: string;
  overtimeEligibleHours: number;
  overtimeExcludedHours: number;
  adjustmentEarnings?: number;
  adjustmentDeductions?: number;
  adjustmentEmployerCosts?: number;
  salaryRevisionId?: string | null;
  salaryEffectiveDate?: string | null;
  /** Rekap kehadiran periode ini (informatif; tidak mengubah nominal upah). */
  attendanceSummary?: AttendanceRecap;
  payroll: PayrollItemResult;
}

export interface PayrollPeriodRecord {
  period_key: string;
  status: PayrollPeriodStatus;
  snapshot_json: {
    generatedAt?: string;
    rows?: PayrollPreviewRow[];
    anomalies?: string[];
  };
  total_gross: number;
  total_deductions: number;
  total_take_home: number;
  total_employer_cost: number;
  locked_by: string | null;
  locked_at: string | null;
  reopen_reason: string;
  updated_at: string;
}

export type CollectionStatus =
  | 'not_due'
  | 'due_soon'
  | 'overdue'
  | 'promise_to_pay'
  | 'disputed'
  | 'collection_hold'
  | 'settled'
  | 'written_off';

export interface CollectionCaseRecord {
  id: string;
  order_code: string;
  status: CollectionStatus;
  due_date: string | null;
  promise_date: string | null;
  assigned_to: string;
  dispute_reason: string;
  updated_at: string;
}

export interface CollectionActivityRecord {
  id: string;
  case_id: string;
  order_code: string;
  channel: 'wa' | 'call' | 'email' | 'visit' | 'internal';
  outcome: string;
  promise_date: string | null;
  note: string;
  actor: string;
  created_at: string;
}

export interface ReceivableItemView {
  orderCode: string;
  customerName: string;
  customerWaMasked: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  daysOverdue: number;
  agingBucket: 'not_due' | '1_7' | '8_30' | '31_60' | 'over_60';
  collectionStatus: CollectionStatus;
  promiseDate: string | null;
  disputeReason: string;
  reminderPaused: boolean;
  activities: CollectionActivityRecord[];
}

export type IncidentSeverity = 'P0' | 'P1' | 'P2' | 'P3';
export type IncidentStatus =
  | 'detected'
  | 'acknowledged'
  | 'assigned'
  | 'investigating'
  | 'mitigated'
  | 'resolved'
  | 'closed';

export interface SystemIncidentRecord {
  id: string;
  title: string;
  module: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  correlation_id: string;
  summary: string;
  assigned_to: string;
  root_cause: string;
  mitigation: string;
  reported_by: string;
  created_at: string;
  updated_at: string;
}

export interface IncidentUpdateRecord {
  id: string;
  incident_id: string;
  status: string;
  note: string;
  actor: string;
  created_at: string;
}

export interface UserIssueReportRecord {
  id: string;
  category: string;
  module: string;
  description: string;
  correlation_id: string;
  reported_by: string;
  incident_id: string | null;
  created_at: string;
}

interface LocalOpsState {
  employees: EmployeeRecord[];
  attendanceEvents: AttendanceEventRecord[];
  attendanceAdjustments: AttendanceAdjustmentRecord[];
  leaveRequests: LeaveRequestRecord[];
  leaveBalances: LeaveBalanceRecord[];
  workSchedules: EmployeeWorkScheduleRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  payrollAdjustments: PayrollAdjustmentRecord[];
  salaryRevisions: SalaryRevisionRecord[];
  payrollPeriods: PayrollPeriodRecord[];
  collectionCases: CollectionCaseRecord[];
  collectionActivities: CollectionActivityRecord[];
  incidents: SystemIncidentRecord[];
  incidentUpdates: IncidentUpdateRecord[];
  issueReports: UserIssueReportRecord[];
}

function sanitizeText(raw: string, max = 500): string {
  const masked = maskPhonesInText(String(raw ?? '').trim());
  return masked
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|secret|token|api[_-]?key)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .slice(0, max);
}

function resolveOpsFile(): string {
  const override = (process.env.INTORMA_DATA_DIR || '').trim();
  const dir = override ? path.resolve(override) : path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'intorma-ops.json');
}

function emptyOpsState(): LocalOpsState {
  return {
    employees: [],
    attendanceEvents: [],
    attendanceAdjustments: [],
    leaveRequests: [],
    leaveBalances: [],
    workSchedules: [],
    overtimeRequests: [],
    payrollAdjustments: [],
    salaryRevisions: [],
    payrollPeriods: [],
    collectionCases: [],
    collectionActivities: [],
    incidents: [],
    incidentUpdates: [],
    issueReports: [],
  };
}

function readLocalOps(): LocalOpsState {
  const file = resolveOpsFile();
  if (!fs.existsSync(file)) return emptyOpsState();
  try {
    return { ...emptyOpsState(), ...(JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LocalOpsState>) };
  } catch {
    return emptyOpsState();
  }
}

function writeLocalOps(state: LocalOpsState): void {
  const file = resolveOpsFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

export async function ensureOpsSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists employees (
    id text primary key,
    employee_code text unique not null,
    full_name text not null,
    phone text not null default '',
    department text not null default '',
    position_title text not null default '',
    job_grade text not null default 'G1',
    work_location_id text not null default 'default',
    regency_code text not null default '6172',
    employment_type text not null check (employment_type in ('PKWTT', 'PKWT', 'DAILY', 'APPRENTICESHIP')),
    employment_start_date date not null,
    employment_end_date date,
    has_probation_flag boolean not null default false,
    probation_months integer not null default 0 check (probation_months >= 0 and probation_months <= 12),
    has_written_contract boolean not null default true,
    social_security_enrolled boolean not null default true,
    apprenticeship_agreement_ref text not null default '',
    apprenticeship_mentor text not null default '',
    apprenticeship_has_allowance boolean not null default false,
    apprenticeship_has_coverage boolean not null default false,
    apprenticeship_duration_months integer not null default 0,
    basic_salary bigint not null check (basic_salary >= 0),
    fixed_allowances bigint not null default 0 check (fixed_allowances >= 0),
    non_fixed_allowances bigint not null default 0 check (non_fixed_allowances >= 0),
    active boolean not null default true,
    linked_username text,
    created_by text not null default 'admin',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`alter table employees add column if not exists linked_username text`);
  await sql.query(`create unique index if not exists idx_employees_linked_username_unique
    on employees (lower(linked_username))
    where linked_username is not null and linked_username <> ''`);
  await sql.query(`create table if not exists attendance_events (
    id text primary key,
    employee_id text not null references employees(id),
    event_type text not null check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end')),
    event_at timestamptz not null,
    source text not null default 'app',
    note text not null default '',
    recorded_by text not null,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`alter table attendance_events drop constraint if exists attendance_events_event_type_check`);
  await sql.query(`alter table attendance_events add constraint attendance_events_event_type_check check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'))`);
  await sql.query(`create table if not exists attendance_adjustments (
    id text primary key,
    employee_id text not null references employees(id),
    original_event_id text references attendance_events(id),
    event_type text not null check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end')),
    adjusted_event_at timestamptz not null,
    reason text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
  await sql.query(`alter table attendance_adjustments drop constraint if exists attendance_adjustments_event_type_check`);
  await sql.query(`alter table attendance_adjustments add constraint attendance_adjustments_event_type_check check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'))`);
  await sql.query(`create table if not exists leave_requests (
    id text primary key,
    employee_id text not null references employees(id),
    leave_type text not null check (leave_type in ('annual', 'sick', 'permit', 'unpaid')),
    start_date date not null,
    end_date date not null,
    days integer not null check (days >= 1),
    reason text not null default '',
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
  await sql.query(`alter table leave_requests add column if not exists decision_note text not null default ''`);
  await sql.query(`create table if not exists leave_balances (
    id text primary key,
    employee_id text not null references employees(id),
    year integer not null check (year >= 2000 and year <= 2100),
    entitlement_days integer not null check (entitlement_days >= 0 and entitlement_days <= 365),
    carryover_days integer not null default 0 check (carryover_days >= 0 and carryover_days <= 365),
    note text not null default '',
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, year)
  )`);
  await sql.query(`create index if not exists idx_leave_requests_emp_status_year
    on leave_requests (employee_id, status, leave_type, start_date)`);
  await sql.query(`create table if not exists employee_work_schedules (
    employee_id text primary key references employees(id),
    shift_start_time text not null check (shift_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    shift_end_time text not null check (shift_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    break_duration_minutes integer not null default 90 check (break_duration_minutes >= 0 and break_duration_minutes <= 240),
    late_tolerance_minutes integer not null default 10 check (late_tolerance_minutes >= 0 and late_tolerance_minutes <= 60),
    updated_by text not null,
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists overtime_requests (
    id text primary key,
    employee_id text not null references employees(id),
    work_date date not null,
    hours numeric(5,2) not null check (hours > 0 and hours <= 16),
    reason text not null,
    worker_consented boolean not null default false,
    status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED_AND_VERIFIED', 'REJECTED')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
  await sql.query(`create table if not exists payroll_periods (
    period_key text primary key,
    status text not null default 'DRAFT' check (
      status in (
        'DRAFT', 'CALCULATED', 'HR_REVIEW', 'FINANCE_REVIEW',
        'OWNER_APPROVED', 'LOCKED', 'PAYMENT_PROCESSING', 'PAID', 'REOPENED_WITH_APPROVAL'
      )
    ),
    snapshot_json jsonb not null default '{}'::jsonb,
    total_gross bigint not null default 0,
    total_deductions bigint not null default 0,
    total_take_home bigint not null default 0,
    total_employer_cost bigint not null default 0,
    locked_by text,
    locked_at timestamptz,
    reopen_reason text not null default '',
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists payroll_adjustments (
    id text primary key,
    employee_id text not null references employees(id),
    period_key text not null check (period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    kind text not null check (kind in (
      'bonus', 'commission', 'other_earning', 'adjustment_earning',
      'bpjs_employee', 'tax', 'loan_repayment', 'other_deduction',
      'bpjs_employer', 'other_employer_cost'
    )),
    amount bigint not null check (amount > 0),
    note text not null default '',
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, period_key, kind)
  )`);
  await sql.query(`create index if not exists idx_payroll_adjustments_period_emp
    on payroll_adjustments (period_key, employee_id)`);
  await sql.query(`create table if not exists employee_salary_revisions (
    id text primary key,
    employee_id text not null references employees(id),
    effective_date date not null,
    basic_salary bigint not null check (basic_salary > 0 and basic_salary <= 1000000000),
    fixed_allowances bigint not null default 0 check (fixed_allowances >= 0 and fixed_allowances <= 500000000),
    non_fixed_allowances bigint not null default 0 check (non_fixed_allowances >= 0 and non_fixed_allowances <= 500000000),
    reason text not null default '',
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, effective_date)
  )`);
  await sql.query(`create index if not exists idx_employee_salary_revisions_emp_date
    on employee_salary_revisions (employee_id, effective_date desc)`);
  await sql.query(`create table if not exists collection_cases (
    id text primary key,
    order_code text unique not null,
    status text not null default 'not_due' check (
      status in ('not_due', 'due_soon', 'overdue', 'promise_to_pay', 'disputed', 'collection_hold', 'settled', 'written_off')
    ),
    due_date date,
    promise_date date,
    assigned_to text not null default '',
    dispute_reason text not null default '',
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists collection_activities (
    id text primary key,
    case_id text not null references collection_cases(id),
    order_code text not null,
    channel text not null check (channel in ('wa', 'call', 'email', 'visit', 'internal')),
    outcome text not null default '',
    promise_date date,
    note text not null default '',
    actor text not null,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists system_incidents (
    id text primary key,
    title text not null,
    module text not null default 'app',
    severity text not null check (severity in ('P0', 'P1', 'P2', 'P3')),
    status text not null default 'detected' check (
      status in ('detected', 'acknowledged', 'assigned', 'investigating', 'mitigated', 'resolved', 'closed')
    ),
    correlation_id text not null default '',
    summary text not null default '',
    assigned_to text not null default '',
    root_cause text not null default '',
    mitigation text not null default '',
    reported_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists incident_updates (
    id text primary key,
    incident_id text not null references system_incidents(id),
    status text not null,
    note text not null,
    actor text not null,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create table if not exists user_issue_reports (
    id text primary key,
    category text not null default 'bug',
    module text not null default 'general',
    description text not null,
    correlation_id text not null default '',
    reported_by text not null,
    incident_id text references system_incidents(id),
    created_at timestamptz not null default now()
  )`);
}

function asDateStr(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function asIsoStr(val: unknown): string {
  if (!val) return new Date().toISOString();
  return new Date(String(val)).toISOString();
}

const DEFAULT_ANNUAL_LEAVE_DAYS = 12;

/** Validasi tanggal kalender YYYY-MM-DD (menolak 2026-02-31). */
function isValidIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

async function resolveDefaultAnnualLeaveDays(): Promise<number> {
  const cfg = await configRepo.resolveValue('hr.annual_leave_days').catch(() => null);
  const n = Number(cfg?.value);
  return Number.isFinite(n) && n >= 0 && n <= 365 ? Math.round(n) : DEFAULT_ANNUAL_LEAVE_DAYS;
}

function mapLeaveRow(r: Record<string, unknown>): LeaveRequestRecord {
  return {
    ...r,
    start_date: asDateStr(r.start_date),
    end_date: asDateStr(r.end_date),
    days: Number(r.days),
    decision_note: String(r.decision_note ?? ''),
    created_at: asIsoStr(r.created_at),
    decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
  } as LeaveRequestRecord;
}

function mapLeaveBalanceRow(r: Record<string, unknown>): LeaveBalanceRecord {
  return {
    id: String(r.id),
    employee_id: String(r.employee_id),
    year: Number(r.year),
    entitlement_days: Number(r.entitlement_days),
    carryover_days: Number(r.carryover_days),
    note: String(r.note ?? ''),
    updated_by: String(r.updated_by ?? ''),
    updated_at: asIsoStr(r.updated_at),
  };
}

function mapWorkScheduleRow(r: Record<string, unknown>): EmployeeWorkScheduleRecord {
  return {
    employee_id: String(r.employee_id),
    shift_start_time: String(r.shift_start_time),
    shift_end_time: String(r.shift_end_time),
    break_duration_minutes: Number(r.break_duration_minutes),
    late_tolerance_minutes: Number(r.late_tolerance_minutes),
    updated_by: String(r.updated_by ?? ''),
    updated_at: asIsoStr(r.updated_at),
  };
}

function mapPayrollAdjustmentRow(r: Record<string, unknown>): PayrollAdjustmentRecord {
  return {
    id: String(r.id),
    employee_id: String(r.employee_id),
    period_key: String(r.period_key),
    kind: String(r.kind) as PayrollAdjustmentKind,
    amount: Number(r.amount),
    note: String(r.note ?? ''),
    updated_by: String(r.updated_by ?? ''),
    updated_at: asIsoStr(r.updated_at),
  };
}

function mapSalaryRevisionRow(r: Record<string, unknown>): SalaryRevisionRecord {
  return {
    id: String(r.id),
    employee_id: String(r.employee_id),
    effective_date: asDateStr(r.effective_date),
    basic_salary: Number(r.basic_salary),
    fixed_allowances: Number(r.fixed_allowances),
    non_fixed_allowances: Number(r.non_fixed_allowances),
    reason: String(r.reason ?? ''),
    created_by: String(r.created_by ?? ''),
    created_at: asIsoStr(r.created_at),
    updated_by: String(r.updated_by ?? r.created_by ?? ''),
    updated_at: asIsoStr(r.updated_at ?? r.created_at),
  };
}

interface PayrollPeriodSources {
  attendanceEvents: AttendanceEventRecord[];
  attendanceAdjustments: AttendanceAdjustmentRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  leaveRequests: LeaveRequestRecord[];
}

/** Tanggal 1 bulan berikutnya (YYYY-MM-01) dari kunci periode YYYY-MM. */
function nextPeriodStart(periodKey: string): string {
  const [y, m] = periodKey.split('-').map((n) => Number.parseInt(n, 10));
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
}

/** Terapkan jadwal khusus karyawan di atas jadwal global; data tidak valid jatuh ke jadwal global. */
function applyEmployeeScheduleOverride(
  globalSchedule: WorkScheduleConfig,
  row: EmployeeWorkScheduleRecord | null | undefined,
): WorkScheduleConfig {
  if (!row) return globalSchedule;
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const ob = Number(row.break_duration_minutes);
  const ot = Number(row.late_tolerance_minutes);
  if (
    !hhmm.test(row.shift_start_time) ||
    !hhmm.test(row.shift_end_time) ||
    !Number.isFinite(ob) ||
    ob < 0 ||
    ob > 240 ||
    !Number.isFinite(ot) ||
    ot < 0 ||
    ot > 60
  ) {
    return globalSchedule;
  }
  return {
    shiftStartTime: row.shift_start_time,
    shiftEndTime: row.shift_end_time,
    breakDurationMinutes: Math.round(ob),
    lateToleranceMinutes: Math.round(ot),
  };
}

/**
 * Ambil data sumber payroll yang dibatasi ke periode (bukan snapshot 100 baris
 * terbaru) agar preview periode lama tidak kehilangan lembur/cuti/absensi.
 */
async function loadPayrollPeriodSources(periodKey: string): Promise<PayrollPeriodSources> {
  const startDate = `${periodKey}-01`;
  const endDate = nextPeriodStart(periodKey);
  const startIso = new Date(`${startDate}T00:00:00+07:00`).toISOString();
  const endIso = new Date(`${endDate}T00:00:00+07:00`).toISOString();
  const sql = await getReadyPgSql();
  if (!sql) {
    const s = readLocalOps();
    const events = s.attendanceEvents.filter((ev) => wibDateOf(ev.event_at).startsWith(`${periodKey}-`));
    const eventIds = new Set(events.map((ev) => ev.id));
    return {
      attendanceEvents: events,
      attendanceAdjustments: (s.attendanceAdjustments ?? []).filter(
        (a) => a.status === 'approved' && !!a.original_event_id && eventIds.has(a.original_event_id),
      ),
      overtimeRequests: s.overtimeRequests.filter((o) => o.work_date.startsWith(`${periodKey}-`)),
      leaveRequests: (s.leaveRequests ?? []).filter((l) => l.start_date.startsWith(`${periodKey}-`)),
    };
  }
  await ensureOpsSchema(sql);
  const [evRows, adjRows, otRows, leaveRows] = await Promise.all([
    sql.query(
      'select * from attendance_events where event_at >= $1 and event_at < $2 order by event_at asc',
      [startIso, endIso],
    ),
    sql.query(
      `select * from attendance_adjustments
        where status = 'approved' and original_event_id in (
          select id from attendance_events where event_at >= $1 and event_at < $2
        )`,
      [startIso, endIso],
    ),
    sql.query(
      'select * from overtime_requests where work_date >= $1 and work_date < $2 order by created_at desc',
      [startDate, endDate],
    ),
    sql.query(
      'select * from leave_requests where start_date >= $1 and start_date < $2 order by created_at desc',
      [startDate, endDate],
    ),
  ]);
  return {
    attendanceEvents: (evRows as Array<Record<string, unknown>>).map((r) => ({
      ...r,
      event_at: asIsoStr(r.event_at),
      created_at: asIsoStr(r.created_at),
    })) as AttendanceEventRecord[],
    attendanceAdjustments: (adjRows as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      employee_id: String(r.employee_id),
      original_event_id: r.original_event_id ? String(r.original_event_id) : null,
      event_type: String(r.event_type) as AttendanceEventType,
      adjusted_event_at: asIsoStr(r.adjusted_event_at),
      reason: String(r.reason ?? ''),
      status: String(r.status) as AttendanceAdjustmentRecord['status'],
      requested_by: String(r.requested_by ?? ''),
      approved_by: r.approved_by ? String(r.approved_by) : null,
      created_at: asIsoStr(r.created_at),
      decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
    })),
    overtimeRequests: (otRows as Array<Record<string, unknown>>).map((r) => ({
      ...r,
      work_date: asDateStr(r.work_date),
      hours: Number(r.hours),
      created_at: asIsoStr(r.created_at),
      decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
    })) as OvertimeRequestRecord[],
    leaveRequests: (leaveRows as Array<Record<string, unknown>>).map(mapLeaveRow),
  };
}

export const opsRepo = {
  async getHrSnapshot(): Promise<{
    employees: EmployeeRecord[];
    attendanceEvents: AttendanceEventRecord[];
    attendanceAdjustments: AttendanceAdjustmentRecord[];
    leaveRequests: LeaveRequestRecord[];
    leaveBalances: LeaveBalanceSummary[];
    workSchedules: EmployeeWorkScheduleRecord[];
    overtimeRequests: OvertimeRequestRecord[];
    payrollAdjustments: PayrollAdjustmentRecord[];
    salaryRevisions: SalaryRevisionRecord[];
    payrollPeriods: PayrollPeriodRecord[];
  }> {
    const sql = await getReadyPgSql();
    const defaultAnnualLeaveDays = await resolveDefaultAnnualLeaveDays();
    const currentYear = Number(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 4));
    const buildSummaries = (
      employees: EmployeeRecord[],
      balanceRows: LeaveBalanceRecord[],
      usedByEmp: Map<string, number>,
    ): LeaveBalanceSummary[] =>
      employees.map((emp) => {
        const row = balanceRows.find((b) => b.employee_id === emp.id && Number(b.year) === currentYear);
        const entitlementDays = row ? Number(row.entitlement_days) : defaultAnnualLeaveDays;
        const carryoverDays = row ? Number(row.carryover_days) : 0;
        const usedDays = usedByEmp.get(emp.id) ?? 0;
        return {
          employeeId: emp.id,
          year: currentYear,
          entitlementDays,
          carryoverDays,
          usedDays,
          remainingDays: Math.max(0, entitlementDays + carryoverDays - usedDays),
        };
      });

    if (!sql) {
      const s = readLocalOps();
      const usedByEmp = new Map<string, number>();
      for (const l of s.leaveRequests) {
        if (
          l.status === 'approved' &&
          l.leave_type === 'annual' &&
          String(l.start_date).slice(0, 4) === String(currentYear)
        ) {
          usedByEmp.set(l.employee_id, (usedByEmp.get(l.employee_id) ?? 0) + Number(l.days));
        }
      }
      return {
        employees: s.employees,
        attendanceEvents: s.attendanceEvents.slice(0, 100),
        attendanceAdjustments: s.attendanceAdjustments.slice(0, 100),
        leaveRequests: s.leaveRequests.slice(0, 100).map((l) => ({ ...l, decision_note: l.decision_note ?? '' })),
        leaveBalances: buildSummaries(s.employees, s.leaveBalances ?? [], usedByEmp),
        workSchedules: (s.workSchedules ?? []).map((w) => ({ ...w })),
        overtimeRequests: s.overtimeRequests.slice(0, 100),
        payrollAdjustments: (s.payrollAdjustments ?? [])
          .map((a) => ({ ...a }))
          .sort(
            (a, b) =>
              b.period_key.localeCompare(a.period_key) ||
              a.employee_id.localeCompare(b.employee_id) ||
              a.kind.localeCompare(b.kind),
          ),
        salaryRevisions: (s.salaryRevisions ?? [])
          .map((r) => ({ ...r }))
          .sort(
            (a, b) =>
              a.employee_id.localeCompare(b.employee_id) ||
              b.effective_date.localeCompare(a.effective_date),
          ),
        payrollPeriods: s.payrollPeriods,
      };
    }
    await ensureOpsSchema(sql);
    const [emps, evs, adjs, leaves, balances, usedRows, schedules, ots, adjustments, revisions, periods] = await Promise.all([
      sql.query('select * from employees order by employee_code asc'),
      sql.query('select * from attendance_events order by event_at desc limit 100'),
      sql.query('select * from attendance_adjustments order by created_at desc limit 100'),
      sql.query('select * from leave_requests order by created_at desc limit 100'),
      sql.query('select * from leave_balances order by year desc'),
      sql.query(
        `select employee_id, coalesce(sum(days), 0)::int as used_days
           from leave_requests
          where status = 'approved' and leave_type = 'annual' and start_date >= $1 and start_date < $2
          group by employee_id`,
        [`${currentYear}-01-01`, `${currentYear + 1}-01-01`],
      ),
      sql.query('select * from employee_work_schedules order by employee_id asc'),
      sql.query('select * from overtime_requests order by created_at desc limit 100'),
      sql.query('select * from payroll_adjustments order by period_key desc, employee_id asc, kind asc'),
      sql.query('select * from employee_salary_revisions order by employee_id asc, effective_date desc, created_at desc'),
      sql.query('select * from payroll_periods order by period_key desc limit 24'),
    ]);
    const mappedEmployees = (emps as Array<Record<string, unknown>>).map((r) => ({
      ...r,
      employment_start_date: asDateStr(r.employment_start_date),
      employment_end_date: r.employment_end_date ? asDateStr(r.employment_end_date) : null,
      basic_salary: Number(r.basic_salary),
      fixed_allowances: Number(r.fixed_allowances),
      non_fixed_allowances: Number(r.non_fixed_allowances),
      created_at: asIsoStr(r.created_at),
      updated_at: asIsoStr(r.updated_at),
    })) as EmployeeRecord[];
    const usedByEmp = new Map<string, number>();
    for (const r of usedRows as Array<Record<string, unknown>>) {
      usedByEmp.set(String(r.employee_id), Number(r.used_days ?? 0));
    }
    return {
      employees: mappedEmployees,
      attendanceEvents: (evs as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        event_at: asIsoStr(r.event_at),
        created_at: asIsoStr(r.created_at),
      })) as AttendanceEventRecord[],
      attendanceAdjustments: (adjs as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        adjusted_event_at: asIsoStr(r.adjusted_event_at),
        created_at: asIsoStr(r.created_at),
        decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
      })) as AttendanceAdjustmentRecord[],
      leaveRequests: (leaves as Array<Record<string, unknown>>).map(mapLeaveRow),
      leaveBalances: buildSummaries(
        mappedEmployees,
        (balances as Array<Record<string, unknown>>).map(mapLeaveBalanceRow),
        usedByEmp,
      ),
      workSchedules: (schedules as Array<Record<string, unknown>>).map(mapWorkScheduleRow),
      overtimeRequests: (ots as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        work_date: asDateStr(r.work_date),
        hours: Number(r.hours),
        created_at: asIsoStr(r.created_at),
        decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
      })) as OvertimeRequestRecord[],
      payrollAdjustments: (adjustments as Array<Record<string, unknown>>).map(mapPayrollAdjustmentRow),
      salaryRevisions: (revisions as Array<Record<string, unknown>>).map(mapSalaryRevisionRow),
      payrollPeriods: (periods as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        total_gross: Number(r.total_gross),
        total_deductions: Number(r.total_deductions),
        total_take_home: Number(r.total_take_home),
        total_employer_cost: Number(r.total_employer_cost),
        locked_at: r.locked_at ? asIsoStr(r.locked_at) : null,
        updated_at: asIsoStr(r.updated_at),
      })) as PayrollPeriodRecord[],
    };
  },

  async createEmployee(
    input: Omit<EmployeeRecord, 'id' | 'active' | 'created_by' | 'created_at' | 'updated_at'>,
    actor: string,
  ): Promise<{ ok: true; employee: EmployeeRecord } | { ok: false; status: number; error: string; code?: string }> {
    const wageRules = await configRepo.listWageRules();
    const minWage = resolveMinimumWageRule(wageRules, input.regency_code, input.employment_start_date);
    const empCheck = validateEmploymentRules({
      employmentType: input.employment_type,
      hasProbationFlag: input.has_probation_flag,
      probationMonths: input.probation_months,
      hasWrittenContract: input.has_written_contract,
      probationSalary: input.has_probation_flag ? input.basic_salary + input.fixed_allowances : undefined,
      applicableMinimumWage: minWage.rule?.amount,
      socialSecurityEnrolled: input.social_security_enrolled,
      apprenticeship:
        input.employment_type === 'APPRENTICESHIP'
          ? {
              hasWrittenAgreement: Boolean(input.apprenticeship_agreement_ref.trim()),
              hasMentor: Boolean(input.apprenticeship_mentor.trim()),
              hasAllowance: input.apprenticeship_has_allowance,
              hasWorkAccidentAndDeathCoverage: input.apprenticeship_has_coverage,
              durationMonths: input.apprenticeship_duration_months,
            }
          : undefined,
    });
    if (!empCheck.ok) return { ok: false, status: 400, error: empCheck.error, code: empCheck.code };

    const now = new Date().toISOString();
    const emp: EmployeeRecord = {
      ...input,
      id: `emp-${crypto.randomUUID()}`,
      active: true,
      created_by: actor,
      created_at: now,
      updated_at: now,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      if (s.employees.some((e) => e.employee_code === emp.employee_code)) {
        return { ok: false, status: 409, error: 'Kode karyawan sudah terdaftar.' };
      }
      s.employees.push(emp);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      try {
        await sql.query(
          `insert into employees (
             id, employee_code, full_name, phone, department, position_title, job_grade,
             work_location_id, regency_code, employment_type, employment_start_date, employment_end_date,
             has_probation_flag, probation_months, has_written_contract, social_security_enrolled,
             apprenticeship_agreement_ref, apprenticeship_mentor, apprenticeship_has_allowance,
             apprenticeship_has_coverage, apprenticeship_duration_months,
             basic_salary, fixed_allowances, non_fixed_allowances, active, created_by
           ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,true,$25)`,
          [
            emp.id, emp.employee_code, emp.full_name, emp.phone, emp.department, emp.position_title,
            emp.job_grade, emp.work_location_id, emp.regency_code, emp.employment_type,
            emp.employment_start_date, emp.employment_end_date, emp.has_probation_flag,
            emp.probation_months, emp.has_written_contract, emp.social_security_enrolled,
            emp.apprenticeship_agreement_ref, emp.apprenticeship_mentor, emp.apprenticeship_has_allowance,
            emp.apprenticeship_has_coverage, emp.apprenticeship_duration_months,
            emp.basic_salary, emp.fixed_allowances, emp.non_fixed_allowances, emp.created_by,
          ],
        );
      } catch (err) {
        return {
          ok: false,
          status: 409,
          error: err instanceof Error && /unique|duplicate/i.test(err.message)
            ? 'Kode karyawan sudah terdaftar.'
            : 'Gagal menyimpan data karyawan.',
        };
      }
    }
    await storeRepo.addAudit(actor, 'EMPLOYEE_CREATED', emp.employee_code, `${emp.full_name} (${emp.employment_type})`);
    return { ok: true, employee: emp };
  },

  async linkEmployeeUsername(
    employeeId: string,
    username: string,
    actor: string,
  ): Promise<{ ok: true; employee: EmployeeRecord } | { ok: false; status: number; error: string }> {
    const cleanUser = username.trim().toLowerCase();
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    let updated: EmployeeRecord | null = null;
    if (!sql) {
      const s = readLocalOps();
      const target = s.employees.find((e) => e.id === employeeId);
      if (!target) return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      if (
        cleanUser &&
        s.employees.some(
          (e) => e.id !== employeeId && (e.linked_username ?? '').trim().toLowerCase() === cleanUser,
        )
      ) {
        return { ok: false, status: 409, error: `Akun "${cleanUser}" sudah tertaut ke karyawan lain.` };
      }
      target.linked_username = cleanUser || null;
      target.updated_at = now;
      updated = target;
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      try {
        const rows = (await sql.query(
          `update employees set linked_username = $2, updated_at = now() where id = $1 returning *`,
          [employeeId, cleanUser || null],
        )) as Array<Record<string, unknown>>;
        if (!rows.length) return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
        const r = rows[0];
        updated = {
          ...r,
          employment_start_date: asDateStr(r.employment_start_date),
          employment_end_date: r.employment_end_date ? asDateStr(r.employment_end_date) : null,
          basic_salary: Number(r.basic_salary),
          fixed_allowances: Number(r.fixed_allowances),
          non_fixed_allowances: Number(r.non_fixed_allowances),
          linked_username: r.linked_username ? String(r.linked_username) : null,
          created_at: asIsoStr(r.created_at),
          updated_at: asIsoStr(r.updated_at),
        } as EmployeeRecord;
      } catch (err) {
        return {
          ok: false,
          status: 409,
          error: err instanceof Error && /unique|duplicate/i.test(err.message)
            ? `Akun "${cleanUser}" sudah tertaut ke karyawan lain.`
            : 'Gagal menautkan akun karyawan.',
        };
      }
    }
    await storeRepo.addAudit(
      actor,
      'EMPLOYEE_USER_LINKED',
      updated.employee_code,
      cleanUser ? `Ditautkan ke akun ${cleanUser}` : 'Tautan akun dilepas',
    );
    return { ok: true, employee: updated };
  },

  async resolveWorkSchedule(employeeId?: string): Promise<WorkScheduleConfig> {
    const [startCfg, endCfg, breakCfg, tolCfg] = await Promise.all([
      configRepo.resolveValue('hr.shift_start_time').catch(() => null),
      configRepo.resolveValue('hr.shift_end_time').catch(() => null),
      configRepo.resolveValue('hr.break_duration_minutes').catch(() => null),
      configRepo.resolveValue('hr.late_tolerance_minutes').catch(() => null),
    ]);
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    const shiftStartTime = typeof startCfg?.value === 'string' && hhmm.test(startCfg.value) ? startCfg.value : '08:00';
    const shiftEndTime = typeof endCfg?.value === 'string' && hhmm.test(endCfg.value) ? endCfg.value : '17:00';
    const b = Number(breakCfg?.value);
    const breakDurationMinutes = Number.isFinite(b) && b >= 0 && b <= 240 ? Math.round(b) : 90;
    const t = Number(tolCfg?.value);
    const lateToleranceMinutes = Number.isFinite(t) && t >= 0 && t <= 60 ? Math.round(t) : 10;
    const globalSchedule: WorkScheduleConfig = { shiftStartTime, shiftEndTime, breakDurationMinutes, lateToleranceMinutes };
    if (!employeeId) return globalSchedule;

    const sql = await getReadyPgSql();
    let row: EmployeeWorkScheduleRecord | null = null;
    if (!sql) {
      const s = readLocalOps();
      row = (s.workSchedules ?? []).find((w) => w.employee_id === employeeId) ?? null;
    } else {
      await ensureOpsSchema(sql);
      const rows = (await sql.query(
        'select * from employee_work_schedules where employee_id = $1 limit 1',
        [employeeId],
      )) as Array<Record<string, unknown>>;
      row = rows[0] ? mapWorkScheduleRow(rows[0]) : null;
    }
    return applyEmployeeScheduleOverride(globalSchedule, row);
  },

  async setEmployeeWorkSchedule(input: {
    employeeId: string;
    shiftStartTime: string;
    shiftEndTime: string;
    breakDurationMinutes: number;
    lateToleranceMinutes: number;
    actor: string;
  }): Promise<{ ok: true; schedule: EmployeeWorkScheduleRecord } | { ok: false; status: number; error: string }> {
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    const toMin = (value: string) => {
      const [h, m] = value.split(':').map((n) => Number.parseInt(n, 10));
      return h * 60 + m;
    };
    if (!hhmm.test(input.shiftStartTime) || !hhmm.test(input.shiftEndTime)) {
      return { ok: false, status: 400, error: 'Jam masuk dan pulang harus berformat HH:mm.' };
    }
    if (!Number.isInteger(input.breakDurationMinutes) || input.breakDurationMinutes < 0 || input.breakDurationMinutes > 240) {
      return { ok: false, status: 400, error: 'Durasi istirahat harus 0 sampai 240 menit.' };
    }
    if (!Number.isInteger(input.lateToleranceMinutes) || input.lateToleranceMinutes < 0 || input.lateToleranceMinutes > 60) {
      return { ok: false, status: 400, error: 'Toleransi telat harus 0 sampai 60 menit.' };
    }
    if (toMin(input.shiftEndTime) <= toMin(input.shiftStartTime)) {
      return { ok: false, status: 400, error: 'Jam pulang harus setelah jam masuk (shift lintas hari belum didukung).' };
    }
    const now = new Date().toISOString();
    const rec: EmployeeWorkScheduleRecord = {
      employee_id: input.employeeId,
      shift_start_time: input.shiftStartTime,
      shift_end_time: input.shiftEndTime,
      break_duration_minutes: input.breakDurationMinutes,
      late_tolerance_minutes: input.lateToleranceMinutes,
      updated_by: input.actor,
      updated_at: now,
    };
    const sql = await getReadyPgSql();
    let schedule: EmployeeWorkScheduleRecord;
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (s.workSchedules ??= []);
      const idx = rows.findIndex((w) => w.employee_id === input.employeeId);
      if (idx >= 0) rows[idx] = rec;
      else rows.push(rec);
      writeLocalOps(s);
      schedule = rec;
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (await sql.query(
        `insert into employee_work_schedules (
           employee_id, shift_start_time, shift_end_time, break_duration_minutes, late_tolerance_minutes, updated_by
         ) values ($1,$2,$3,$4,$5,$6)
         on conflict (employee_id) do update set
           shift_start_time = excluded.shift_start_time,
           shift_end_time = excluded.shift_end_time,
           break_duration_minutes = excluded.break_duration_minutes,
           late_tolerance_minutes = excluded.late_tolerance_minutes,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning *`,
        [
          input.employeeId,
          input.shiftStartTime,
          input.shiftEndTime,
          input.breakDurationMinutes,
          input.lateToleranceMinutes,
          input.actor,
        ],
      )) as Array<Record<string, unknown>>;
      schedule = mapWorkScheduleRow(rows[0]);
    }
    await storeRepo.addAudit(
      input.actor,
      'EMPLOYEE_SCHEDULE_UPDATED',
      input.employeeId,
      `${input.shiftStartTime}–${input.shiftEndTime} WIB, istirahat ${input.breakDurationMinutes}m, toleransi ${input.lateToleranceMinutes}m`,
    );
    return { ok: true, schedule };
  },

  async clearEmployeeWorkSchedule(input: {
    employeeId: string;
    actor: string;
  }): Promise<{ ok: true; cleared: boolean } | { ok: false; status: number; error: string }> {
    const sql = await getReadyPgSql();
    let cleared = false;
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = s.workSchedules ?? [];
      const next = rows.filter((w) => w.employee_id !== input.employeeId);
      cleared = next.length !== rows.length;
      if (cleared) {
        s.workSchedules = next;
        writeLocalOps(s);
      }
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (await sql.query(
        'delete from employee_work_schedules where employee_id = $1 returning employee_id',
        [input.employeeId],
      )) as Array<Record<string, unknown>>;
      cleared = rows.length > 0;
    }
    if (cleared) {
      await storeRepo.addAudit(input.actor, 'EMPLOYEE_SCHEDULE_CLEARED', input.employeeId, 'Kembali ke jadwal global');
    }
    return { ok: true, cleared };
  },

  async getMyAttendance(actor: string): Promise<{
    linked: boolean;
    employee: Pick<EmployeeRecord, 'id' | 'employee_code' | 'full_name' | 'department' | 'position_title' | 'employment_type'> | null;
    todayDateWib: string;
    todayStatus: 'belum_masuk' | 'sudah_masuk' | 'istirahat' | 'sudah_pulang';
    lateToleranceMinutes: number;
    schedule: WorkScheduleConfig;
    todaySummary: {
      actualBreakMinutes: number;
      breakCount: number;
      breakOverMinutes: number;
      netWorkMinutes: number;
    };
    events: AttendanceEventRecord[];
    adjustments: AttendanceAdjustmentRecord[];
  }> {
    const cleanActor = actor.trim().toLowerCase();
    const toWibDate = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
    const todayDateWib = toWibDate(new Date().toISOString());

    const sql = await getReadyPgSql();
    let emp: EmployeeRecord | undefined;
    let events: AttendanceEventRecord[] = [];
    let adjustments: AttendanceAdjustmentRecord[] = [];

    if (!sql) {
      const s = readLocalOps();
      emp = s.employees.find((e) => e.active && (e.linked_username ?? '').trim().toLowerCase() === cleanActor);
      if (emp) {
        events = s.attendanceEvents.filter((ev) => ev.employee_id === emp!.id).slice(0, 40);
        adjustments = s.attendanceAdjustments.filter((adj) => adj.employee_id === emp!.id).slice(0, 20);
      }
    } else {
      await ensureOpsSchema(sql);
      const empRows = (await sql.query(
        `select id, employee_code, full_name, department, position_title, employment_type
         from employees where active = true and lower(linked_username) = $1 limit 1`,
        [cleanActor],
      )) as Array<Record<string, unknown>>;
      if (empRows.length) {
        emp = empRows[0] as unknown as EmployeeRecord;
        const [evRows, adjRows] = await Promise.all([
          sql.query('select * from attendance_events where employee_id = $1 order by event_at desc limit 40', [emp.id]),
          sql.query('select * from attendance_adjustments where employee_id = $1 order by created_at desc limit 20', [emp.id]),
        ]);
        events = (evRows as Array<Record<string, unknown>>).map((r) => ({
          ...r,
          event_at: asIsoStr(r.event_at),
          created_at: asIsoStr(r.created_at),
        })) as AttendanceEventRecord[];
        adjustments = (adjRows as Array<Record<string, unknown>>).map((r) => ({
          ...r,
          adjusted_event_at: asIsoStr(r.adjusted_event_at),
          created_at: asIsoStr(r.created_at),
          decided_at: r.decided_at ? asIsoStr(r.decided_at) : null,
        })) as AttendanceAdjustmentRecord[];
      }
    }

    const schedule = await this.resolveWorkSchedule(emp?.id);
    const { lateToleranceMinutes, breakDurationMinutes } = schedule;

    if (!emp) {
      return {
        linked: false,
        employee: null,
        todayDateWib,
        todayStatus: 'belum_masuk',
        lateToleranceMinutes,
        schedule,
        todaySummary: { actualBreakMinutes: 0, breakCount: 0, breakOverMinutes: 0, netWorkMinutes: 0 },
        events: [],
        adjustments: [],
      };
    }

    const todayEvents = events.filter((ev) => toWibDate(ev.event_at) === todayDateWib);
    const latestToday = todayEvents[0];
    const todayStatus: 'belum_masuk' | 'sudah_masuk' | 'istirahat' | 'sudah_pulang' = !latestToday
      ? 'belum_masuk'
      : latestToday.event_type === 'clock_in' || latestToday.event_type === 'break_end'
        ? 'sudah_masuk'
        : latestToday.event_type === 'break_start'
          ? 'istirahat'
          : 'sudah_pulang';

    // Hitung durasi istirahat & kerja bersih hari ini secara kronologis
    const chron = [...todayEvents].reverse();
    let breakMs = 0;
    let breakCount = 0;
    let activeBreakStart: number | null = null;
    let firstInMs: number | null = null;
    let lastOutMs: number | null = null;
    for (const ev of chron) {
      const t = new Date(ev.event_at).getTime();
      if (ev.event_type === 'clock_in' && firstInMs === null) firstInMs = t;
      if (ev.event_type === 'break_start') {
        activeBreakStart = t;
        breakCount += 1;
      } else if (ev.event_type === 'break_end' && activeBreakStart !== null) {
        breakMs += Math.max(0, t - activeBreakStart);
        activeBreakStart = null;
      } else if (ev.event_type === 'clock_out') {
        if (activeBreakStart !== null) {
          breakMs += Math.max(0, t - activeBreakStart);
          activeBreakStart = null;
        }
        lastOutMs = t;
      }
    }
    const endRefMs = lastOutMs ?? Date.now();
    const ongoingBreakMs = activeBreakStart !== null && lastOutMs === null ? Math.max(0, endRefMs - activeBreakStart) : 0;
    const actualBreakMinutes = Math.round((breakMs + ongoingBreakMs) / 60_000);
    const breakOverMinutes = breakDurationMinutes > 0 ? Math.max(0, actualBreakMinutes - breakDurationMinutes) : 0;
    const grossWorkMinutes = firstInMs !== null ? Math.max(0, Math.round((endRefMs - firstInMs) / 60_000)) : 0;
    const netWorkMinutes = Math.max(0, grossWorkMinutes - actualBreakMinutes);

    return {
      linked: true,
      employee: {
        id: emp.id,
        employee_code: emp.employee_code,
        full_name: emp.full_name,
        department: emp.department,
        position_title: emp.position_title,
        employment_type: emp.employment_type,
      },
      todayDateWib,
      todayStatus,
      lateToleranceMinutes,
      schedule,
      todaySummary: { actualBreakMinutes, breakCount, breakOverMinutes, netWorkMinutes },
      events,
      adjustments,
    };
  },

  async selfClock(input: {
    actor: string;
    eventType: AttendanceEventType;
    note?: string;
  }): Promise<
    | { ok: true; event: AttendanceEventRecord; attendanceCheck: AttendanceCheckResult }
    | { ok: false; status: number; error: string }
  > {
    const state = await this.getMyAttendance(input.actor);
    if (!state.linked || !state.employee) {
      return {
        ok: false,
        status: 409,
        error: 'Akun login Anda belum ditautkan ke data karyawan. Hubungi Owner di menu HR & Payroll → Karyawan.',
      };
    }
    if (input.eventType === 'clock_in' && state.todayStatus !== 'belum_masuk') {
      return {
        ok: false,
        status: 409,
        error:
          state.todayStatus === 'sudah_pulang'
            ? 'Anda sudah absen pulang hari ini. Absen masuk hanya sekali per hari kerja.'
            : 'Anda sudah absen masuk hari ini. Lakukan absen pulang saat shift selesai.',
      };
    }
    if (input.eventType === 'break_start' && state.todayStatus !== 'sudah_masuk') {
      return {
        ok: false,
        status: 409,
        error:
          state.todayStatus === 'istirahat'
            ? 'Anda sedang dalam waktu istirahat.'
            : 'Anda harus absen masuk terlebih dahulu sebelum memulai istirahat.',
      };
    }
    if (input.eventType === 'break_end' && state.todayStatus !== 'istirahat') {
      return { ok: false, status: 409, error: 'Anda tidak sedang dalam status istirahat.' };
    }
    if (input.eventType === 'clock_out' && state.todayStatus !== 'sudah_masuk' && state.todayStatus !== 'istirahat') {
      return { ok: false, status: 409, error: 'Anda belum absen masuk hari ini.' };
    }
    return this.recordAttendance({
      employeeId: state.employee.id,
      eventType: input.eventType,
      source: 'self-app',
      note: input.note,
      actor: input.actor,
    });
  },

  async selfRequestAdjustment(input: {
    actor: string;
    eventType: AttendanceEventType;
    adjustedEventAt: string;
    reason: string;
  }): Promise<{ ok: true; adjustment: AttendanceAdjustmentRecord } | { ok: false; status: number; error: string }> {
    const state = await this.getMyAttendance(input.actor);
    if (!state.linked || !state.employee) {
      return {
        ok: false,
        status: 409,
        error: 'Akun login Anda belum ditautkan ke data karyawan. Hubungi Owner di menu HR & Payroll → Karyawan.',
      };
    }
    const result = await this.requestAttendanceAdjustment({
      employeeId: state.employee.id,
      eventType: input.eventType,
      adjustedEventAt: input.adjustedEventAt,
      reason: input.reason,
      actor: input.actor,
    });
    if (!result.ok) return result;
    return { ok: true, adjustment: result.adjustment };
  },

  async recordAttendance(input: {
    employeeId: string;
    eventType: AttendanceEventType;
    eventAt?: string;
    source?: string;
    note?: string;
    actor: string;
  }): Promise<
    | { ok: true; event: AttendanceEventRecord; attendanceCheck: AttendanceCheckResult }
    | { ok: false; status: number; error: string }
  > {
    const now = new Date().toISOString();
    let eventAt = now;
    if (input.eventAt) {
      const parsed = new Date(input.eventAt);
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, status: 400, error: 'Waktu absensi tidak valid.' };
      }
      eventAt = parsed.toISOString();
    }
    const ev: AttendanceEventRecord = {
      id: `att-${crypto.randomUUID()}`,
      employee_id: input.employeeId,
      event_type: input.eventType,
      event_at: eventAt,
      source: input.source ?? 'app',
      note: sanitizeText(input.note ?? '', 200),
      recorded_by: input.actor,
      created_at: now,
    };

    const schedule = await this.resolveWorkSchedule(input.employeeId);
    const parseMin = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    const dt = new Date(ev.event_at);
    const wibMinutesOfDay = ((dt.getUTCHours() + 7) % 24) * 60 + dt.getUTCMinutes();
    const shiftStartMin = parseMin(schedule.shiftStartTime);
    const shiftEndMin = parseMin(schedule.shiftEndTime);
    const lateMinutes = ev.event_type === 'clock_in' ? Math.max(0, wibMinutesOfDay - shiftStartMin) : 0;
    const isLate = ev.event_type === 'clock_in' && lateMinutes > schedule.lateToleranceMinutes;
    const earlyLeaveMinutes = ev.event_type === 'clock_out' ? Math.max(0, shiftEndMin - wibMinutesOfDay) : 0;
    const isEarlyLeave = ev.event_type === 'clock_out' && earlyLeaveMinutes > 0;

    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      s.attendanceEvents.unshift(ev);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      await sql.query(
        `insert into attendance_events (id, employee_id, event_type, event_at, source, note, recorded_by)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [ev.id, ev.employee_id, ev.event_type, ev.event_at, ev.source, ev.note, ev.recorded_by],
      );
    }
    const suffix = isLate
      ? ` (terlambat ${lateMinutes}m > toleransi ${schedule.lateToleranceMinutes}m)`
      : isEarlyLeave
        ? ` (pulang lebih awal ${earlyLeaveMinutes}m sebelum ${schedule.shiftEndTime} WIB)`
        : '';
    await storeRepo.addAudit(input.actor, 'ATTENDANCE_RECORDED', input.employeeId, `${ev.event_type} @ ${ev.event_at}${suffix}`);
    return {
      ok: true,
      event: ev,
      attendanceCheck: {
        ...schedule,
        lateMinutes,
        isLate,
        earlyLeaveMinutes,
        isEarlyLeave,
      },
    };
  },

  async requestAttendanceAdjustment(input: {
    employeeId: string;
    originalEventId?: string | null;
    eventType: AttendanceEventType;
    adjustedEventAt: string;
    reason: string;
    actor: string;
  }): Promise<{ ok: true; adjustment: AttendanceAdjustmentRecord } | { ok: false; status: number; error: string }> {
    const parsedDate = new Date(input.adjustedEventAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return { ok: false, status: 400, error: 'Waktu koreksi absensi tidak valid.' };
    }
    const originalEventId = (input.originalEventId ?? '').trim() || null;
    const rec: AttendanceAdjustmentRecord = {
      id: `adj-${crypto.randomUUID()}`,
      employee_id: input.employeeId,
      original_event_id: originalEventId,
      event_type: input.eventType,
      adjusted_event_at: parsedDate.toISOString(),
      reason: sanitizeText(input.reason, 300),
      status: 'pending',
      requested_by: input.actor,
      approved_by: null,
      created_at: new Date().toISOString(),
      decided_at: null,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      if (
        originalEventId &&
        !s.attendanceEvents.some((ev) => ev.id === originalEventId && ev.employee_id === input.employeeId)
      ) {
        return { ok: false, status: 404, error: 'Event absensi asli tidak ditemukan.' };
      }
      s.attendanceAdjustments.unshift(rec);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      if (originalEventId) {
        const original = await sql.query(
          'select id from attendance_events where id = $1 and employee_id = $2 limit 1',
          [originalEventId, input.employeeId],
        );
        if (!original.length) {
          return { ok: false, status: 404, error: 'Event absensi asli tidak ditemukan.' };
        }
      }
      await sql.query(
        `insert into attendance_adjustments (
           id, employee_id, original_event_id, event_type, adjusted_event_at, reason, status, requested_by
         ) values ($1,$2,$3,$4,$5,$6,'pending',$7)`,
        [rec.id, rec.employee_id, rec.original_event_id, rec.event_type, rec.adjusted_event_at, rec.reason, rec.requested_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'ATTENDANCE_ADJUSTMENT_REQUESTED', input.employeeId, rec.reason);
    return { ok: true, adjustment: rec };
  },

  /**
   * Putuskan pengajuan koreksi absensi (APPROVED/REJECTED).
   *
   * Koreksi yang disetujui TIDAK mengubah event asli (tabel append-only); ia
   * menambah event baru bersumber `adjustment` pada waktu yang dikoreksi agar
   * riwayat dan rekap hari itu mengikuti koreksi. Keputusan kedua atas baris
   * yang sama ditolak 409 supaya koreksi tidak tercatat ganda.
   */
  async decideAttendanceAdjustment(input: {
    id: string;
    decision: 'APPROVED' | 'REJECTED';
    actor: string;
  }): Promise<
    | { ok: true; adjustment: AttendanceAdjustmentRecord; event: AttendanceEventRecord | null }
    | { ok: false; status: number; error: string }
  > {
    const now = new Date().toISOString();
    const nextStatus: AttendanceAdjustmentRecord['status'] = input.decision === 'APPROVED' ? 'approved' : 'rejected';
    const sql = await getReadyPgSql();
    let adjustment: AttendanceAdjustmentRecord;
    let event: AttendanceEventRecord | null = null;

    if (!sql) {
      const s = readLocalOps();
      const row = s.attendanceAdjustments.find((a) => a.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Koreksi absensi tidak ditemukan.' };
      if (row.status !== 'pending') {
        return { ok: false, status: 409, error: `Koreksi absensi sudah diputuskan (${row.status}).` };
      }
      row.status = nextStatus;
      row.approved_by = input.actor;
      row.decided_at = now;
      if (nextStatus === 'approved') {
        event = {
          id: `att-${crypto.randomUUID()}`,
          employee_id: row.employee_id,
          event_type: row.event_type,
          event_at: row.adjusted_event_at,
          source: 'adjustment',
          note: sanitizeText(`Koreksi disetujui: ${row.reason}`, 200),
          recorded_by: input.actor,
          created_at: now,
        };
        s.attendanceEvents.unshift(event);
      }
      writeLocalOps(s);
      adjustment = row;
    } else {
      await ensureOpsSchema(sql);
      const outcome = await sql.transaction<
        | { ok: true; adjustment: AttendanceAdjustmentRecord; event: AttendanceEventRecord | null }
        | { ok: false; status: number; error: string }
      >(async (tx) => {
        const rows = (await tx.query('select * from attendance_adjustments where id = $1 for update', [input.id])) as Array<
          Record<string, unknown>
        >;
        const row = rows[0];
        if (!row) return { ok: false, status: 404, error: 'Koreksi absensi tidak ditemukan.' };
        if (String(row.status) !== 'pending') {
          return { ok: false, status: 409, error: `Koreksi absensi sudah diputuskan (${String(row.status)}).` };
        }
        const adj: AttendanceAdjustmentRecord = {
          id: String(row.id),
          employee_id: String(row.employee_id),
          original_event_id: row.original_event_id ? String(row.original_event_id) : null,
          event_type: String(row.event_type) as AttendanceEventType,
          adjusted_event_at: asIsoStr(row.adjusted_event_at),
          reason: String(row.reason ?? ''),
          status: nextStatus,
          requested_by: String(row.requested_by ?? ''),
          approved_by: input.actor,
          created_at: asIsoStr(row.created_at),
          decided_at: now,
        };
        let createdEvent: AttendanceEventRecord | null = null;
        if (nextStatus === 'approved') {
          const newId = `att-${crypto.randomUUID()}`;
          const note = sanitizeText(`Koreksi disetujui: ${adj.reason}`, 200);
          await tx.query(
            `insert into attendance_events (id, employee_id, event_type, event_at, source, note, recorded_by)
             values ($1,$2,$3,$4,'adjustment',$5,$6)`,
            [newId, adj.employee_id, adj.event_type, adj.adjusted_event_at, note, input.actor],
          );
          createdEvent = {
            id: newId,
            employee_id: adj.employee_id,
            event_type: adj.event_type,
            event_at: adj.adjusted_event_at,
            source: 'adjustment',
            note,
            recorded_by: input.actor,
            created_at: now,
          };
        }
        await tx.query(
          'update attendance_adjustments set status = $2, approved_by = $3, decided_at = $4 where id = $1',
          [input.id, nextStatus, input.actor, now],
        );
        return { ok: true, adjustment: adj, event: createdEvent };
      });
      if (!outcome.ok) return outcome;
      adjustment = outcome.adjustment;
      event = outcome.event;
    }

    await storeRepo.addAudit(
      input.actor,
      'ATTENDANCE_ADJUSTMENT_DECIDED',
      adjustment.employee_id,
      `${input.decision} ${adjustment.id}`,
    );
    return { ok: true, adjustment, event };
  },

  async createOvertimeRequest(input: {
    employeeId: string;
    workDate: string;
    hours: number;
    reason: string;
    workerConsented: boolean;
    actor: string;
  }): Promise<OvertimeRequestRecord> {
    const rec: OvertimeRequestRecord = {
      id: `ot-${crypto.randomUUID()}`,
      employee_id: input.employeeId,
      work_date: input.workDate,
      hours: input.hours,
      reason: sanitizeText(input.reason, 300),
      worker_consented: input.workerConsented,
      status: 'PENDING',
      requested_by: input.actor,
      approved_by: null,
      created_at: new Date().toISOString(),
      decided_at: null,
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      s.overtimeRequests.unshift(rec);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      await sql.query(
        `insert into overtime_requests (id, employee_id, work_date, hours, reason, worker_consented, status, requested_by)
         values ($1,$2,$3,$4,$5,$6,'PENDING',$7)`,
        [rec.id, rec.employee_id, rec.work_date, rec.hours, rec.reason, rec.worker_consented, rec.requested_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'OVERTIME_REQUESTED', input.employeeId, `${rec.work_date} ${rec.hours}j`);
    return rec;
  },

  async decideOvertime(input: {
    id: string;
    decision: 'APPROVED_AND_VERIFIED' | 'REJECTED';
    actor: string;
  }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      const row = s.overtimeRequests.find((r) => r.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Permintaan lembur tidak ditemukan.' };
      if (input.decision === 'APPROVED_AND_VERIFIED' && !row.worker_consented) {
        return { ok: false, status: 400, error: 'Persetujuan pekerja wajib ada sebelum lembur disetujui.' };
      }
      row.status = input.decision;
      row.approved_by = input.actor;
      row.decided_at = now;
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const rows = (await sql.query('select worker_consented from overtime_requests where id = $1', [input.id])) as Array<{ worker_consented: boolean }>;
      if (!rows[0]) return { ok: false, status: 404, error: 'Permintaan lembur tidak ditemukan.' };
      if (input.decision === 'APPROVED_AND_VERIFIED' && !rows[0].worker_consented) {
        return { ok: false, status: 400, error: 'Persetujuan pekerja wajib ada sebelum lembur disetujui.' };
      }
      await sql.query(
        'update overtime_requests set status = $2, approved_by = $3, decided_at = $4 where id = $1',
        [input.id, input.decision, input.actor, now],
      );
    }
    await storeRepo.addAudit(input.actor, 'OVERTIME_DECIDED', input.id, input.decision);
    return { ok: true };
  },

  async createLeaveRequest(input: {
    employeeId: string;
    leaveType: 'annual' | 'sick' | 'permit' | 'unpaid';
    startDate: string;
    endDate: string;
    days: number;
    reason: string;
    actor: string;
  }): Promise<{ ok: true; leave: LeaveRequestRecord } | { ok: false; status: number; error: string }> {
    if (!isValidIsoDate(input.startDate) || !isValidIsoDate(input.endDate)) {
      return { ok: false, status: 400, error: 'Tanggal cuti tidak valid.' };
    }
    if (input.endDate < input.startDate) {
      return { ok: false, status: 400, error: 'Tanggal selesai cuti tidak boleh sebelum tanggal mulai.' };
    }
    if (!Number.isInteger(input.days) || input.days < 1 || input.days > 90) {
      return { ok: false, status: 400, error: 'Jumlah hari cuti harus 1 sampai 90 hari.' };
    }
    const rec: LeaveRequestRecord = {
      id: `lv-${crypto.randomUUID()}`,
      employee_id: input.employeeId,
      leave_type: input.leaveType,
      start_date: input.startDate,
      end_date: input.endDate,
      days: input.days,
      reason: sanitizeText(input.reason, 300),
      status: 'pending',
      requested_by: input.actor,
      approved_by: null,
      created_at: new Date().toISOString(),
      decided_at: null,
      decision_note: '',
    };
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      s.leaveRequests.unshift(rec);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      await sql.query(
        `insert into leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, requested_by)
         values ($1,$2,$3,$4,$5,$6,$7,'pending',$8)`,
        [rec.id, rec.employee_id, rec.leave_type, rec.start_date, rec.end_date, rec.days, rec.reason, rec.requested_by],
      );
    }
    await storeRepo.addAudit(input.actor, 'LEAVE_REQUESTED', input.employeeId, `${rec.leave_type} ${rec.days} hari`);
    return { ok: true, leave: rec };
  },

  /**
   * Atur jatah cuti tahunan khusus untuk seorang karyawan (mengalahkan nilai
   * bawaan `hr.annual_leave_days`). Satu baris per (employee_id, year).
   */
  async upsertLeaveBalance(input: {
    employeeId: string;
    year: number;
    entitlementDays: number;
    carryoverDays?: number;
    note?: string;
    actor: string;
  }): Promise<{ ok: true; balance: LeaveBalanceRecord } | { ok: false; status: number; error: string }> {
    const carryoverDays = input.carryoverDays ?? 0;
    if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2100) {
      return { ok: false, status: 400, error: 'Tahun saldo cuti tidak valid.' };
    }
    if (!Number.isInteger(input.entitlementDays) || input.entitlementDays < 0 || input.entitlementDays > 365) {
      return { ok: false, status: 400, error: 'Jatah cuti tahunan harus 0 sampai 365 hari.' };
    }
    if (!Number.isInteger(carryoverDays) || carryoverDays < 0 || carryoverDays > 365) {
      return { ok: false, status: 400, error: 'Carryover cuti harus 0 sampai 365 hari.' };
    }
    const now = new Date().toISOString();
    const cleanNote = sanitizeText(input.note ?? '', 200);
    const sql = await getReadyPgSql();
    let balance: LeaveBalanceRecord;
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (s.leaveBalances ??= []);
      const existing = rows.find((b) => b.employee_id === input.employeeId && Number(b.year) === input.year);
      if (existing) {
        existing.entitlement_days = input.entitlementDays;
        existing.carryover_days = carryoverDays;
        existing.note = cleanNote;
        existing.updated_by = input.actor;
        existing.updated_at = now;
        balance = existing;
      } else {
        balance = {
          id: `lvb-${crypto.randomUUID()}`,
          employee_id: input.employeeId,
          year: input.year,
          entitlement_days: input.entitlementDays,
          carryover_days: carryoverDays,
          note: cleanNote,
          updated_by: input.actor,
          updated_at: now,
        };
        rows.unshift(balance);
      }
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const employee = await sql.query('select id from employees where id = $1 limit 1', [input.employeeId]);
      if (!employee.length) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (await sql.query(
        `insert into leave_balances (id, employee_id, year, entitlement_days, carryover_days, note, updated_by)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (employee_id, year) do update set
           entitlement_days = excluded.entitlement_days,
           carryover_days = excluded.carryover_days,
           note = excluded.note,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning *`,
        [
          `lvb-${crypto.randomUUID()}`,
          input.employeeId,
          input.year,
          input.entitlementDays,
          carryoverDays,
          cleanNote,
          input.actor,
        ],
      )) as Array<Record<string, unknown>>;
      balance = mapLeaveBalanceRow(rows[0]);
    }
    await storeRepo.addAudit(
      input.actor,
      'LEAVE_BALANCE_UPDATED',
      input.employeeId,
      `${input.year}: jatah ${input.entitlementDays} + carryover ${carryoverDays} hari`,
    );
    return { ok: true, balance };
  },

  /**
   * Putuskan pengajuan cuti (APPROVED/REJECTED).
   *
   * Cuti tahunan yang disetujui tidak boleh melebihi saldo (jatah + carryover)
   * tahun tanggal mulainya; pemakaian dihitung dari cuti berstatus approved.
   * Keputusan kedua atas baris yang sama ditolak 409. Jalur SQL mengunci baris
   * cuti dan baris karyawan agar dua persetujuan bersamaan tidak melampaui saldo.
   */
  async decideLeaveRequest(input: {
    id: string;
    decision: 'APPROVED' | 'REJECTED';
    note?: string;
    actor: string;
  }): Promise<{ ok: true; leave: LeaveRequestRecord } | { ok: false; status: number; error: string }> {
    const now = new Date().toISOString();
    const nextStatus: LeaveRequestRecord['status'] = input.decision === 'APPROVED' ? 'approved' : 'rejected';
    const cleanNote = sanitizeText(input.note ?? '', 200);
    const defaultAnnualLeaveDays = await resolveDefaultAnnualLeaveDays();
    const sql = await getReadyPgSql();
    let leave: LeaveRequestRecord;

    if (!sql) {
      const s = readLocalOps();
      const row = s.leaveRequests.find((l) => l.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Pengajuan cuti tidak ditemukan.' };
      if (row.status !== 'pending') {
        return { ok: false, status: 409, error: `Pengajuan cuti sudah diputuskan (${row.status}).` };
      }
      if (input.decision === 'APPROVED' && row.leave_type === 'annual') {
        const year = String(row.start_date).slice(0, 4);
        const bal = (s.leaveBalances ?? []).find((b) => b.employee_id === row.employee_id && String(b.year) === year);
        const entitlement = bal
          ? Number(bal.entitlement_days) + Number(bal.carryover_days)
          : defaultAnnualLeaveDays;
        const used = s.leaveRequests
          .filter(
            (l) =>
              l.id !== row.id &&
              l.employee_id === row.employee_id &&
              l.status === 'approved' &&
              l.leave_type === 'annual' &&
              String(l.start_date).slice(0, 4) === year,
          )
          .reduce((sum, l) => sum + Number(l.days), 0);
        if (used + Number(row.days) > entitlement) {
          return {
            ok: false,
            status: 409,
            error: `Saldo cuti tahunan tidak cukup: sisa ${Math.max(0, entitlement - used)} hari, pengajuan ${row.days} hari.`,
          };
        }
      }
      row.status = nextStatus;
      row.approved_by = input.actor;
      row.decided_at = now;
      row.decision_note = cleanNote;
      writeLocalOps(s);
      leave = row;
    } else {
      await ensureOpsSchema(sql);
      const outcome = await sql.transaction<
        | { ok: true; leave: LeaveRequestRecord }
        | { ok: false; status: number; error: string }
      >(async (tx) => {
        const rows = (await tx.query('select * from leave_requests where id = $1 for update', [input.id])) as Array<
          Record<string, unknown>
        >;
        const row = rows[0];
        if (!row) return { ok: false, status: 404, error: 'Pengajuan cuti tidak ditemukan.' };
        if (String(row.status) !== 'pending') {
          return { ok: false, status: 409, error: `Pengajuan cuti sudah diputuskan (${String(row.status)}).` };
        }
        const current = mapLeaveRow(row);
        if (input.decision === 'APPROVED' && current.leave_type === 'annual') {
          const year = current.start_date.slice(0, 4);
          await tx.query('select id from employees where id = $1 for update', [current.employee_id]);
          const balRows = (await tx.query(
            'select entitlement_days, carryover_days from leave_balances where employee_id = $1 and year = $2',
            [current.employee_id, Number(year)],
          )) as Array<Record<string, unknown>>;
          const entitlement = balRows[0]
            ? Number(balRows[0].entitlement_days) + Number(balRows[0].carryover_days)
            : defaultAnnualLeaveDays;
          const usedRows = (await tx.query(
            `select coalesce(sum(days), 0)::int as used
               from leave_requests
              where employee_id = $1 and status = 'approved' and leave_type = 'annual'
                and start_date >= $2 and start_date < $3`,
            [current.employee_id, `${year}-01-01`, `${Number(year) + 1}-01-01`],
          )) as Array<Record<string, unknown>>;
          const used = Number(usedRows[0]?.used ?? 0);
          if (used + current.days > entitlement) {
            return {
              ok: false,
              status: 409,
              error: `Saldo cuti tahunan tidak cukup: sisa ${Math.max(0, entitlement - used)} hari, pengajuan ${current.days} hari.`,
            };
          }
        }
        const updated = (await tx.query(
          `update leave_requests
              set status = $2, approved_by = $3, decided_at = $4, decision_note = $5
            where id = $1
            returning *`,
          [input.id, nextStatus, input.actor, now, cleanNote],
        )) as Array<Record<string, unknown>>;
        return { ok: true, leave: mapLeaveRow(updated[0]) };
      });
      if (!outcome.ok) return outcome;
      leave = outcome.leave;
    }

    await storeRepo.addAudit(
      input.actor,
      'LEAVE_DECIDED',
      leave.employee_id,
      `${input.decision} ${leave.id}${leave.decision_note ? `: ${leave.decision_note}` : ''}`,
    );
    return { ok: true, leave };
  },

  async setSalaryRevision(input: {
    employeeId: string;
    effectiveDate: string;
    basicSalary: number;
    fixedAllowances?: number;
    nonFixedAllowances?: number;
    reason?: string;
    actor: string;
  }): Promise<{ ok: true; revision: SalaryRevisionRecord } | { ok: false; status: number; error: string }> {
    if (!isValidIsoDate(input.effectiveDate)) {
      return { ok: false, status: 400, error: 'Tanggal efektif revisi gaji tidak valid (YYYY-MM-DD).' };
    }
    if (input.effectiveDate < '2000-01-01' || input.effectiveDate > '2100-12-31') {
      return { ok: false, status: 400, error: 'Tanggal efektif revisi gaji harus di antara 2000 dan 2100.' };
    }
    if (!Number.isInteger(input.basicSalary) || input.basicSalary < 1 || input.basicSalary > 1_000_000_000) {
      return { ok: false, status: 400, error: 'Gaji pokok revisi harus bilangan bulat 1 sampai 1.000.000.000 rupiah.' };
    }
    const fixedAllowances = input.fixedAllowances ?? 0;
    const nonFixedAllowances = input.nonFixedAllowances ?? 0;
    if (!Number.isInteger(fixedAllowances) || fixedAllowances < 0 || fixedAllowances > 500_000_000) {
      return { ok: false, status: 400, error: 'Tunjangan tetap revisi harus bilangan bulat 0 sampai 500.000.000 rupiah.' };
    }
    if (!Number.isInteger(nonFixedAllowances) || nonFixedAllowances < 0 || nonFixedAllowances > 500_000_000) {
      return { ok: false, status: 400, error: 'Tunjangan tidak tetap revisi harus bilangan bulat 0 sampai 500.000.000 rupiah.' };
    }
    const reason = sanitizeText(input.reason ?? '', 200);
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    let revision: SalaryRevisionRecord;
    if (!sql) {
      const s = readLocalOps();
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (s.salaryRevisions ??= []);
      const existing = rows.find(
        (r) => r.employee_id === input.employeeId && r.effective_date === input.effectiveDate,
      );
      if (existing) {
        existing.basic_salary = input.basicSalary;
        existing.fixed_allowances = fixedAllowances;
        existing.non_fixed_allowances = nonFixedAllowances;
        existing.reason = reason;
        existing.updated_by = input.actor;
        existing.updated_at = now;
        revision = existing;
      } else {
        revision = {
          id: `salrev-${crypto.randomUUID()}`,
          employee_id: input.employeeId,
          effective_date: input.effectiveDate,
          basic_salary: input.basicSalary,
          fixed_allowances: fixedAllowances,
          non_fixed_allowances: nonFixedAllowances,
          reason,
          created_by: input.actor,
          created_at: now,
          updated_by: input.actor,
          updated_at: now,
        };
        rows.unshift(revision);
      }
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const outcome = await sql.transaction<
        { ok: true; revision: SalaryRevisionRecord } | { ok: false; status: number; error: string }
      >(async (tx) => {
        const employee = await tx.query('select id from employees where id = $1 limit 1', [input.employeeId]);
        if (!employee.length) {
          return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
        }
        const rows = (await tx.query(
          `insert into employee_salary_revisions (
             id, employee_id, effective_date, basic_salary, fixed_allowances, non_fixed_allowances,
             reason, created_by, created_at, updated_by, updated_at
           ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$8,$9)
           on conflict (employee_id, effective_date) do update set
             basic_salary = excluded.basic_salary,
             fixed_allowances = excluded.fixed_allowances,
             non_fixed_allowances = excluded.non_fixed_allowances,
             reason = excluded.reason,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at
           returning *`,
          [
            `salrev-${crypto.randomUUID()}`,
            input.employeeId,
            input.effectiveDate,
            input.basicSalary,
            fixedAllowances,
            nonFixedAllowances,
            reason,
            input.actor,
            now,
          ],
        )) as Array<Record<string, unknown>>;
        return { ok: true, revision: mapSalaryRevisionRow(rows[0]) };
      });
      if (!outcome.ok) return outcome;
      revision = outcome.revision;
    }
    await storeRepo.addAudit(
      input.actor,
      'SALARY_REVISION_SET',
      input.employeeId,
      `${input.effectiveDate} gaji Rp${input.basicSalary.toLocaleString('id-ID')}${reason ? `: ${reason}` : ''}`,
    );
    return { ok: true, revision };
  },

  async clearSalaryRevision(input: {
    id: string;
    actor: string;
  }): Promise<
    { ok: true; deleted: true; revision: SalaryRevisionRecord } | { ok: false; status: number; error: string }
  > {
    const sql = await getReadyPgSql();
    let removed: SalaryRevisionRecord;
    if (!sql) {
      const s = readLocalOps();
      const rows = s.salaryRevisions ?? [];
      const row = rows.find((r) => r.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Revisi gaji tidak ditemukan.' };
      s.salaryRevisions = rows.filter((r) => r.id !== input.id);
      writeLocalOps(s);
      removed = row;
    } else {
      await ensureOpsSchema(sql);
      const rows = (await sql.query(
        'delete from employee_salary_revisions where id = $1 returning *',
        [input.id],
      )) as Array<Record<string, unknown>>;
      if (!rows[0]) return { ok: false, status: 404, error: 'Revisi gaji tidak ditemukan.' };
      removed = mapSalaryRevisionRow(rows[0]);
    }
    await storeRepo.addAudit(
      input.actor,
      'SALARY_REVISION_DELETED',
      removed.employee_id,
      `${removed.effective_date} gaji Rp${removed.basic_salary.toLocaleString('id-ID')}`,
    );
    return { ok: true, deleted: true, revision: removed };
  },

  async setPayrollAdjustment(input: {
    employeeId: string;
    periodKey: string;
    kind: PayrollAdjustmentKind;
    amount: number;
    note?: string;
    actor: string;
  }): Promise<{ ok: true; adjustment: PayrollAdjustmentRecord } | { ok: false; status: number; error: string }> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.periodKey)) {
      return { ok: false, status: 400, error: 'Periode payroll harus berformat YYYY-MM.' };
    }
    if (!(PAYROLL_ADJUSTMENT_KINDS as readonly string[]).includes(input.kind)) {
      return { ok: false, status: 400, error: 'Jenis penyesuaian payroll tidak dikenal.' };
    }
    if (!Number.isInteger(input.amount) || input.amount < 1 || input.amount > 500_000_000) {
      return { ok: false, status: 400, error: 'Nominal penyesuaian harus bilangan bulat 1 sampai 500.000.000 rupiah.' };
    }
    const note = sanitizeText(input.note ?? '', 200);
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    let adjustment: PayrollAdjustmentRecord;
    if (!sql) {
      const s = readLocalOps();
      const period = s.payrollPeriods.find((p) => p.period_key === input.periodKey);
      if (period) {
        const editCheck = assertPayrollEditable(period.status);
        if (!editCheck.ok) return { ok: false, status: 409, error: editCheck.error };
      }
      if (!s.employees.some((e) => e.id === input.employeeId)) {
        return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
      }
      const rows = (s.payrollAdjustments ??= []);
      const existing = rows.find(
        (a) => a.employee_id === input.employeeId && a.period_key === input.periodKey && a.kind === input.kind,
      );
      if (existing) {
        existing.amount = input.amount;
        existing.note = note;
        existing.updated_by = input.actor;
        existing.updated_at = now;
        adjustment = existing;
      } else {
        adjustment = {
          id: `padj-${crypto.randomUUID()}`,
          employee_id: input.employeeId,
          period_key: input.periodKey,
          kind: input.kind,
          amount: input.amount,
          note,
          updated_by: input.actor,
          updated_at: now,
        };
        rows.unshift(adjustment);
      }
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      const outcome = await sql.transaction<
        { ok: true; adjustment: PayrollAdjustmentRecord } | { ok: false; status: number; error: string }
      >(async (tx) => {
        const periodRows = (await tx.query(
          'select status from payroll_periods where period_key = $1 for update',
          [input.periodKey],
        )) as Array<Record<string, unknown>>;
        if (periodRows[0]) {
          const editCheck = assertPayrollEditable(String(periodRows[0].status) as PayrollPeriodStatus);
          if (!editCheck.ok) return { ok: false, status: 409, error: editCheck.error };
        }
        const employee = await tx.query('select id from employees where id = $1 limit 1', [input.employeeId]);
        if (!employee.length) {
          return { ok: false, status: 404, error: 'Karyawan tidak ditemukan.' };
        }
        const rows = (await tx.query(
          `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, note, updated_by)
           values ($1,$2,$3,$4,$5,$6,$7)
           on conflict (employee_id, period_key, kind) do update set
             amount = excluded.amount,
             note = excluded.note,
             updated_by = excluded.updated_by,
             updated_at = now()
           returning *`,
          [
            `padj-${crypto.randomUUID()}`,
            input.employeeId,
            input.periodKey,
            input.kind,
            input.amount,
            note,
            input.actor,
          ],
        )) as Array<Record<string, unknown>>;
        return { ok: true, adjustment: mapPayrollAdjustmentRow(rows[0]) };
      });
      if (!outcome.ok) return outcome;
      adjustment = outcome.adjustment;
    }
    await storeRepo.addAudit(
      input.actor,
      'PAYROLL_ADJUSTMENT_SET',
      input.employeeId,
      `${input.periodKey} ${input.kind} Rp${input.amount.toLocaleString('id-ID')}${note ? `: ${note}` : ''}`,
    );
    return { ok: true, adjustment };
  },

  async clearPayrollAdjustment(input: {
    id: string;
    actor: string;
  }): Promise<
    { ok: true; deleted: true; adjustment: PayrollAdjustmentRecord } | { ok: false; status: number; error: string }
  > {
    const sql = await getReadyPgSql();
    let removed: PayrollAdjustmentRecord;
    if (!sql) {
      const s = readLocalOps();
      const rows = s.payrollAdjustments ?? [];
      const row = rows.find((a) => a.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Penyesuaian payroll tidak ditemukan.' };
      const period = s.payrollPeriods.find((p) => p.period_key === row.period_key);
      if (period) {
        const editCheck = assertPayrollEditable(period.status);
        if (!editCheck.ok) return { ok: false, status: 409, error: editCheck.error };
      }
      s.payrollAdjustments = rows.filter((a) => a.id !== input.id);
      writeLocalOps(s);
      removed = row;
    } else {
      await ensureOpsSchema(sql);
      const outcome = await sql.transaction<
        { ok: true; adjustment: PayrollAdjustmentRecord } | { ok: false; status: number; error: string }
      >(async (tx) => {
        const peek = (await tx.query('select period_key from payroll_adjustments where id = $1', [input.id])) as Array<
          Record<string, unknown>
        >;
        if (!peek[0]) return { ok: false, status: 404, error: 'Penyesuaian payroll tidak ditemukan.' };
        const periodKey = String(peek[0].period_key);
        const periodRows = (await tx.query(
          'select status from payroll_periods where period_key = $1 for update',
          [periodKey],
        )) as Array<Record<string, unknown>>;
        if (periodRows[0]) {
          const editCheck = assertPayrollEditable(String(periodRows[0].status) as PayrollPeriodStatus);
          if (!editCheck.ok) return { ok: false, status: 409, error: editCheck.error };
        }
        const rows = (await tx.query('select * from payroll_adjustments where id = $1 for update', [input.id])) as Array<
          Record<string, unknown>
        >;
        if (!rows[0]) return { ok: false, status: 404, error: 'Penyesuaian payroll tidak ditemukan.' };
        const existing = mapPayrollAdjustmentRow(rows[0]);
        await tx.query('delete from payroll_adjustments where id = $1', [input.id]);
        return { ok: true, adjustment: existing };
      });
      if (!outcome.ok) return outcome;
      removed = outcome.adjustment;
    }
    await storeRepo.addAudit(
      input.actor,
      'PAYROLL_ADJUSTMENT_DELETED',
      removed.employee_id,
      `${removed.period_key} ${removed.kind} Rp${removed.amount.toLocaleString('id-ID')}`,
    );
    return { ok: true, deleted: true, adjustment: removed };
  },

  async generatePayrollPreview(
    periodKey: string,
    actor: string,
  ): Promise<{ ok: true; period: PayrollPeriodRecord } | { ok: false; status: number; error: string }> {
    const hr = await this.getHrSnapshot();
    const existingPeriod = hr.payrollPeriods.find((p) => p.period_key === periodKey);
    if (existingPeriod) {
      const editCheck = assertPayrollEditable(existingPeriod.status);
      if (!editCheck.ok) return { ok: false, status: 409, error: editCheck.error };
    }
    // Sumber per periode dimuat khusus: snapshot HR dibatasi 100 baris terbaru.
    const periodSources = await loadPayrollPeriodSources(periodKey);
    const globalSchedule = await this.resolveWorkSchedule();

    const [wageRules, divisorCfg, microExCfg] = await Promise.all([
      configRepo.listWageRules(),
      configRepo.resolveValue('payroll.overtime_divisor').catch(() => null),
      configRepo.resolveValue('payroll.micro_small_exception_verified').catch(() => null),
    ]);
    const policy = {
      ...DEFAULT_SALARY_POLICY,
      overtimeDivisor: Number(divisorCfg?.value) > 0 ? Number(divisorCfg?.value) : DEFAULT_SALARY_POLICY.overtimeDivisor,
    };
    const microException = microExCfg?.value === true;
    const asOfDate = `${periodKey}-28`;
    const rows: PayrollPreviewRow[] = [];
    const anomalies: string[] = [];

    for (const emp of hr.employees.filter((e) => e.active)) {
      const tenureMonths = completedMonthsBetween(emp.employment_start_date, asOfDate);
      const activeRevision =
        hr.salaryRevisions
          .filter((r) => r.employee_id === emp.id && r.effective_date <= asOfDate)
          .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0] ?? null;
      const effectiveBasicSalary = activeRevision ? Number(activeRevision.basic_salary) : emp.basic_salary;
      const effectiveFixedAllowances = activeRevision ? Number(activeRevision.fixed_allowances) : emp.fixed_allowances;
      const effectiveNonFixedAllowances = activeRevision
        ? Number(activeRevision.non_fixed_allowances)
        : emp.non_fixed_allowances;
      const minWage = resolveMinimumWageRule(wageRules, emp.regency_code, `${periodKey}-01`);
      const wageCheck = validateMinimumWage({
        tenureMonths,
        basicSalary: effectiveBasicSalary,
        fixedAllowances: effectiveFixedAllowances,
        nonFixedAllowances: effectiveNonFixedAllowances,
        minimumRule: minWage.rule,
        grade: emp.job_grade,
        microSmallVerifiedException: microException,
      });
      if (!wageCheck.ok) anomalies.push(`${emp.employee_code} (${emp.full_name}): ${wageCheck.message}`);
      if (wageCheck.verificationWarning) {
        anomalies.push(`${emp.employee_code}: ${wageCheck.verificationWarning}`);
      }

      const monthOts = periodSources.overtimeRequests.filter(
        (o) => o.employee_id === emp.id && o.work_date.startsWith(periodKey),
      );
      const ot = calculateLegalOvertime({
        basicSalary: effectiveBasicSalary,
        fixedAllowances: effectiveFixedAllowances,
        entries: monthOts.map((o) => ({ hours: o.hours, status: o.status })),
        policy,
      });
      if (ot.excludedHours > 0) {
        anomalies.push(`${emp.employee_code}: ${ot.excludedHours} jam lembur belum disetujui (tidak dihitung).`);
      }

      const paidLeaveDays = periodSources.leaveRequests
        .filter((l) => l.employee_id === emp.id && l.status === 'approved' && l.leave_type !== 'unpaid' && l.start_date.startsWith(periodKey))
        .reduce((s, l) => s + l.days, 0);
      const unpaidDays = periodSources.leaveRequests
        .filter((l) => l.employee_id === emp.id && l.status === 'approved' && l.leave_type === 'unpaid' && l.start_date.startsWith(periodKey))
        .reduce((s, l) => s + l.days, 0);

      const schedule = applyEmployeeScheduleOverride(
        globalSchedule,
        hr.workSchedules.find((w) => w.employee_id === emp.id) ?? null,
      );
      const attendanceSummary = summarizeAttendancePeriod({
        periodKey,
        employeeId: emp.id,
        events: periodSources.attendanceEvents,
        approvedAdjustments: periodSources.attendanceAdjustments,
        schedule,
      });
      if (attendanceSummary.lateDays > 0) {
        anomalies.push(
          `${emp.employee_code}: terlambat ${attendanceSummary.lateDays} hari (total ${attendanceSummary.lateMinutes} menit).`,
        );
      }
      if (attendanceSummary.earlyLeaveDays > 0) {
        anomalies.push(
          `${emp.employee_code}: pulang lebih awal ${attendanceSummary.earlyLeaveDays} hari (total ${attendanceSummary.earlyLeaveMinutes} menit).`,
        );
      }
      if (attendanceSummary.missingClockOutDays > 0) {
        anomalies.push(`${emp.employee_code}: ${attendanceSummary.missingClockOutDays} hari belum absen pulang.`);
      }

      const adjustmentByKind = new Map<PayrollAdjustmentKind, number>();
      for (const adj of hr.payrollAdjustments) {
        if (adj.employee_id !== emp.id || adj.period_key !== periodKey) continue;
        const amount = Number(adj.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        adjustmentByKind.set(adj.kind, (adjustmentByKind.get(adj.kind) ?? 0) + amount);
      }
      const adjAmount = (kind: PayrollAdjustmentKind) => adjustmentByKind.get(kind) ?? 0;
      const adjustmentEarnings =
        adjAmount('bonus') + adjAmount('commission') + adjAmount('other_earning') + adjAmount('adjustment_earning');
      const adjustmentDeductions =
        adjAmount('bpjs_employee') + adjAmount('tax') + adjAmount('loan_repayment') + adjAmount('other_deduction');
      const adjustmentEmployerCosts = adjAmount('bpjs_employer') + adjAmount('other_employer_cost');

      const payroll = calculatePayrollItem({
        employeeId: emp.id,
        periodKey,
        periodStatus: 'CALCULATED',
        basicSalary: effectiveBasicSalary,
        fixedAllowances: effectiveFixedAllowances,
        nonFixedAllowancesEarned: effectiveNonFixedAllowances,
        overtimePay: ot.totalOvertimePay,
        approvedCommission: adjAmount('commission'),
        approvedBonus: adjAmount('bonus'),
        otherEarnings: adjAmount('other_earning'),
        approvedAdjustments: adjAmount('adjustment_earning'),
        employeeSocialSecurityShare: adjAmount('bpjs_employee'),
        incomeTaxWithholding: adjAmount('tax'),
        authorizedLoanRepayment: adjAmount('loan_repayment'),
        otherLawfulDeductions: adjAmount('other_deduction'),
        employerSocialSecurityShare: adjAmount('bpjs_employer'),
        otherEmployerCosts: adjAmount('other_employer_cost'),
        paidLeaveDays,
        unpaidAbsentDaysVerified: unpaidDays,
        policyVersion: `cfg-epoch-${configRepo.getCacheEpoch()}`,
      });

      rows.push({
        employeeId: emp.id,
        employeeCode: emp.employee_code,
        fullName: emp.full_name,
        jobGrade: emp.job_grade,
        regencyCode: emp.regency_code,
        tenureMonths,
        minimumWageStatus: minWage.status,
        minimumWageCheckOk: wageCheck.ok,
        minimumWageMessage: wageCheck.message,
        verificationWarning: wageCheck.verificationWarning,
        overtimeEligibleHours: ot.eligibleHours,
        overtimeExcludedHours: ot.excludedHours,
        adjustmentEarnings,
        adjustmentDeductions,
        adjustmentEmployerCosts,
        salaryRevisionId: activeRevision?.id ?? null,
        salaryEffectiveDate: activeRevision?.effective_date ?? null,
        attendanceSummary,
        payroll,
      });
    }

    const now = new Date().toISOString();
    const period: PayrollPeriodRecord = {
      period_key: periodKey,
      status: 'CALCULATED',
      snapshot_json: { generatedAt: now, rows, anomalies },
      total_gross: rows.reduce((s, r) => s + r.payroll.grossPay, 0),
      total_deductions: rows.reduce((s, r) => s + r.payroll.employeeDeductions, 0),
      total_take_home: rows.reduce((s, r) => s + r.payroll.takeHomePay, 0),
      total_employer_cost: rows.reduce((s, r) => s + r.payroll.employerTotalCost, 0),
      locked_by: null,
      locked_at: null,
      reopen_reason: existingPeriod?.reopen_reason ?? '',
      updated_at: now,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      const idx = s.payrollPeriods.findIndex((p) => p.period_key === periodKey);
      if (idx >= 0) s.payrollPeriods[idx] = period;
      else s.payrollPeriods.unshift(period);
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      await sql.query(
        `insert into payroll_periods (
           period_key, status, snapshot_json, total_gross, total_deductions,
           total_take_home, total_employer_cost, reopen_reason, updated_at
         ) values ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9)
         on conflict (period_key) do update set
           status = excluded.status,
           snapshot_json = excluded.snapshot_json,
           total_gross = excluded.total_gross,
           total_deductions = excluded.total_deductions,
           total_take_home = excluded.total_take_home,
           total_employer_cost = excluded.total_employer_cost,
           updated_at = excluded.updated_at`,
        [
          period.period_key, period.status, JSON.stringify(period.snapshot_json),
          period.total_gross, period.total_deductions, period.total_take_home,
          period.total_employer_cost, period.reopen_reason, period.updated_at,
        ],
      );
    }
    await storeRepo.addAudit(actor, 'PAYROLL_PREVIEW_GENERATED', periodKey, `${rows.length} karyawan, THP Rp${period.total_take_home.toLocaleString('id-ID')}`);
    return { ok: true, period };
  },

  async setPayrollPeriodStatus(input: {
    periodKey: string;
    targetStatus: 'LOCKED' | 'REOPENED_WITH_APPROVAL';
    reason: string;
    actor: string;
  }): Promise<{ ok: true; period: PayrollPeriodRecord } | { ok: false; status: number; error: string }> {
    const now = new Date().toISOString();
    const hr = await this.getHrSnapshot();
    const existing = hr.payrollPeriods.find((p) => p.period_key === input.periodKey);
    if (!existing) return { ok: false, status: 404, error: 'Periode payroll belum dihitung.' };
    if (input.targetStatus === 'REOPENED_WITH_APPROVAL' && input.reason.trim().length < 5) {
      return { ok: false, status: 400, error: 'Alasan buka ulang periode wajib minimal 5 karakter.' };
    }
    const updated: PayrollPeriodRecord = {
      ...existing,
      status: input.targetStatus,
      locked_by: input.targetStatus === 'LOCKED' ? input.actor : existing.locked_by,
      locked_at: input.targetStatus === 'LOCKED' ? now : existing.locked_at,
      reopen_reason: input.targetStatus === 'REOPENED_WITH_APPROVAL' ? sanitizeText(input.reason, 300) : existing.reopen_reason,
      updated_at: now,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      const idx = s.payrollPeriods.findIndex((p) => p.period_key === input.periodKey);
      if (idx >= 0) s.payrollPeriods[idx] = updated;
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      await sql.query(
        `update payroll_periods set status = $2, locked_by = $3, locked_at = $4, reopen_reason = $5, updated_at = $6
          where period_key = $1`,
        [updated.period_key, updated.status, updated.locked_by, updated.locked_at, updated.reopen_reason, updated.updated_at],
      );
    }
    await storeRepo.addAudit(input.actor, `PAYROLL_${input.targetStatus}`, input.periodKey, input.reason || 'Status periode diperbarui');
    return { ok: true, period: updated };
  },

  async getReceivables(): Promise<{
    paymentTermsDays: number;
    reminderDaysBeforeDue: number;
    totals: { totalOutstanding: number; overdueAmount: number; disputedCount: number; count: number };
    items: ReceivableItemView[];
  }> {
    const [orders, termsCfg, remCfg] = await Promise.all([
      storeRepo.getOrders(),
      configRepo.resolveValue('billing.payment_terms_days').catch(() => null),
      configRepo.resolveValue('billing.reminder_days_before_due').catch(() => null),
    ]);
    const paymentTermsDays = Number.isFinite(Number(termsCfg?.value)) ? Number(termsCfg?.value) : 7;
    const reminderDaysBeforeDue = Number.isFinite(Number(remCfg?.value)) ? Number(remCfg?.value) : 2;

    let cases: CollectionCaseRecord[] = [];
    let activities: CollectionActivityRecord[] = [];
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      cases = s.collectionCases;
      activities = s.collectionActivities;
    } else {
      await ensureOpsSchema(sql);
      const [cRows, aRows] = await Promise.all([
        sql.query('select * from collection_cases'),
        sql.query('select * from collection_activities order by created_at desc limit 500'),
      ]);
      cases = (cRows as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        due_date: r.due_date ? asDateStr(r.due_date) : null,
        promise_date: r.promise_date ? asDateStr(r.promise_date) : null,
        updated_at: asIsoStr(r.updated_at),
      })) as CollectionCaseRecord[];
      activities = (aRows as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        promise_date: r.promise_date ? asDateStr(r.promise_date) : null,
        created_at: asIsoStr(r.created_at),
      })) as CollectionActivityRecord[];
    }

    const caseByOrder = new Map(cases.map((c) => [c.order_code, c]));
    const todayMs = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();

    const items: ReceivableItemView[] = [];
    for (const o of orders) {
      if (o.status === 'batal' || o.price == null || o.price <= 0) continue;
      const balance = computePaymentBalance({ total: o.price, paid: o.paid });
      if (balance.remainingAmount <= 0) continue;

      const existing = caseByOrder.get(o.code);
      const baseCreated = new Date(o.created_at);
      const fallbackDue = new Date(baseCreated.getTime() + paymentTermsDays * 86_400_000).toISOString().slice(0, 10);
      const dueDate = existing?.due_date || fallbackDue;
      const dueMs = new Date(`${dueDate}T00:00:00Z`).getTime();
      const daysOverdue = Math.floor((todayMs - dueMs) / 86_400_000);

      const agingBucket: ReceivableItemView['agingBucket'] =
        daysOverdue <= 0 ? 'not_due' : daysOverdue <= 7 ? '1_7' : daysOverdue <= 30 ? '8_30' : daysOverdue <= 60 ? '31_60' : 'over_60';

      const derivedStatus: CollectionStatus = existing?.status
        ? existing.status
        : daysOverdue > 0
          ? 'overdue'
          : daysOverdue >= -reminderDaysBeforeDue
            ? 'due_soon'
            : 'not_due';

      items.push({
        orderCode: o.code,
        customerName: o.name,
        customerWaMasked: maskPhonesInText(o.wa),
        totalAmount: balance.totalAmount,
        paidAmount: balance.dpAmount,
        remainingAmount: balance.remainingAmount,
        dueDate,
        daysOverdue: Math.max(0, daysOverdue),
        agingBucket,
        collectionStatus: derivedStatus,
        promiseDate: existing?.promise_date ?? null,
        disputeReason: existing?.dispute_reason ?? '',
        reminderPaused: derivedStatus === 'disputed' || derivedStatus === 'collection_hold',
        activities: activities.filter((a) => a.order_code === o.code).slice(0, 10),
      });
    }

    items.sort((a, b) => b.daysOverdue - a.daysOverdue || b.remainingAmount - a.remainingAmount);
    return {
      paymentTermsDays,
      reminderDaysBeforeDue,
      totals: {
        totalOutstanding: items.reduce((s, i) => s + i.remainingAmount, 0),
        overdueAmount: items.filter((i) => i.daysOverdue > 0).reduce((s, i) => s + i.remainingAmount, 0),
        disputedCount: items.filter((i) => i.collectionStatus === 'disputed').length,
        count: items.length,
      },
      items,
    };
  },

  async logCollectionActivity(input: {
    orderCode: string;
    channel: 'wa' | 'call' | 'email' | 'visit' | 'internal';
    outcome: string;
    note: string;
    status?: CollectionStatus;
    promiseDate?: string | null;
    disputeReason?: string;
    actor: string;
  }): Promise<{ case: CollectionCaseRecord; activity: CollectionActivityRecord }> {
    const now = new Date().toISOString();
    const sql = await getReadyPgSql();
    let caseId = `col-${crypto.randomUUID()}`;
    const nextStatus: CollectionStatus = input.status ?? (input.promiseDate ? 'promise_to_pay' : 'overdue');

    if (!sql) {
      const s = readLocalOps();
      let col = s.collectionCases.find((c) => c.order_code === input.orderCode);
      if (!col) {
        col = {
          id: caseId,
          order_code: input.orderCode,
          status: nextStatus,
          due_date: null,
          promise_date: input.promiseDate ?? null,
          assigned_to: input.actor,
          dispute_reason: sanitizeText(input.disputeReason ?? '', 300),
          updated_at: now,
        };
        s.collectionCases.push(col);
      } else {
        caseId = col.id;
        col.status = input.status ?? col.status;
        if (input.promiseDate !== undefined) col.promise_date = input.promiseDate;
        if (input.disputeReason !== undefined) col.dispute_reason = sanitizeText(input.disputeReason, 300);
        col.updated_at = now;
      }
      const activity: CollectionActivityRecord = {
        id: `cact-${crypto.randomUUID()}`,
        case_id: caseId,
        order_code: input.orderCode,
        channel: input.channel,
        outcome: sanitizeText(input.outcome, 120),
        promise_date: input.promiseDate ?? null,
        note: sanitizeText(input.note, 400),
        actor: input.actor,
        created_at: now,
      };
      s.collectionActivities.unshift(activity);
      writeLocalOps(s);
      await storeRepo.addAudit(input.actor, 'COLLECTION_ACTIVITY', input.orderCode, `${input.channel}: ${activity.outcome}`);
      return { case: col, activity };
    }

    await ensureOpsSchema(sql);
    const existing = (await sql.query('select id from collection_cases where order_code = $1 limit 1', [input.orderCode])) as Array<{ id: string }>;
    if (existing[0]) {
      caseId = existing[0].id;
      await sql.query(
        `update collection_cases set status = $2, promise_date = coalesce($3, promise_date),
            dispute_reason = case when $4 <> '' then $4 else dispute_reason end, updated_at = $5
          where id = $1`,
        [caseId, nextStatus, input.promiseDate ?? null, sanitizeText(input.disputeReason ?? '', 300), now],
      );
    } else {
      await sql.query(
        `insert into collection_cases (id, order_code, status, promise_date, assigned_to, dispute_reason, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [caseId, input.orderCode, nextStatus, input.promiseDate ?? null, input.actor, sanitizeText(input.disputeReason ?? '', 300), now],
      );
    }
    const activity: CollectionActivityRecord = {
      id: `cact-${crypto.randomUUID()}`,
      case_id: caseId,
      order_code: input.orderCode,
      channel: input.channel,
      outcome: sanitizeText(input.outcome, 120),
      promise_date: input.promiseDate ?? null,
      note: sanitizeText(input.note, 400),
      actor: input.actor,
      created_at: now,
    };
    await sql.query(
      `insert into collection_activities (id, case_id, order_code, channel, outcome, promise_date, note, actor)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [activity.id, activity.case_id, activity.order_code, activity.channel, activity.outcome, activity.promise_date, activity.note, activity.actor],
    );
    await storeRepo.addAudit(input.actor, 'COLLECTION_ACTIVITY', input.orderCode, `${input.channel}: ${activity.outcome}`);
    const col: CollectionCaseRecord = {
      id: caseId,
      order_code: input.orderCode,
      status: nextStatus,
      due_date: null,
      promise_date: input.promiseDate ?? null,
      assigned_to: input.actor,
      dispute_reason: sanitizeText(input.disputeReason ?? '', 300),
      updated_at: now,
    };
    return { case: col, activity };
  },

  async getIncidentsSnapshot(): Promise<{
    incidents: SystemIncidentRecord[];
    updates: IncidentUpdateRecord[];
    issueReports: UserIssueReportRecord[];
  }> {
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      return {
        incidents: s.incidents.slice(0, 100),
        updates: s.incidentUpdates.slice(0, 200),
        issueReports: s.issueReports.slice(0, 100),
      };
    }
    await ensureOpsSchema(sql);
    const [incRows, updRows, repRows] = await Promise.all([
      sql.query('select * from system_incidents order by updated_at desc limit 100'),
      sql.query('select * from incident_updates order by created_at desc limit 200'),
      sql.query('select * from user_issue_reports order by created_at desc limit 100'),
    ]);
    return {
      incidents: (incRows as Array<Record<string, unknown>>).map((r) => ({
        ...r, created_at: asIsoStr(r.created_at), updated_at: asIsoStr(r.updated_at),
      })) as SystemIncidentRecord[],
      updates: (updRows as Array<Record<string, unknown>>).map((r) => ({
        ...r, created_at: asIsoStr(r.created_at),
      })) as IncidentUpdateRecord[],
      issueReports: (repRows as Array<Record<string, unknown>>).map((r) => ({
        ...r, created_at: asIsoStr(r.created_at),
      })) as UserIssueReportRecord[],
    };
  },

  async createIssueAndIncident(input: {
    category: string;
    module: string;
    description: string;
    severity?: IncidentSeverity;
    actor: string;
  }): Promise<{ report: UserIssueReportRecord; incident: SystemIncidentRecord }> {
    const now = new Date().toISOString();
    const corr = crypto.randomBytes(6).toString('hex');
    const cleanDesc = sanitizeText(input.description, 1000);
    const incident: SystemIncidentRecord = {
      id: `inc-${crypto.randomUUID()}`,
      title: sanitizeText(`[${input.module}] ${cleanDesc.slice(0, 80)}`, 140),
      module: sanitizeText(input.module, 60),
      severity: input.severity ?? 'P2',
      status: 'detected',
      correlation_id: corr,
      summary: cleanDesc,
      assigned_to: '',
      root_cause: '',
      mitigation: '',
      reported_by: input.actor,
      created_at: now,
      updated_at: now,
    };
    const report: UserIssueReportRecord = {
      id: `rep-${crypto.randomUUID()}`,
      category: sanitizeText(input.category, 60),
      module: sanitizeText(input.module, 60),
      description: cleanDesc,
      correlation_id: corr,
      reported_by: input.actor,
      incident_id: incident.id,
      created_at: now,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      s.incidents.unshift(incident);
      s.issueReports.unshift(report);
      s.incidentUpdates.unshift({
        id: `iupd-${crypto.randomUUID()}`,
        incident_id: incident.id,
        status: 'detected',
        note: 'Laporan masalah diterima dan disanitasi.',
        actor: input.actor,
        created_at: now,
      });
      writeLocalOps(s);
    } else {
      await ensureOpsSchema(sql);
      await sql.transaction(async (tx) => {
        await tx.query(
          `insert into system_incidents (id, title, module, severity, status, correlation_id, summary, reported_by)
           values ($1,$2,$3,$4,'detected',$5,$6,$7)`,
          [incident.id, incident.title, incident.module, incident.severity, corr, cleanDesc, input.actor],
        );
        await tx.query(
          `insert into user_issue_reports (id, category, module, description, correlation_id, reported_by, incident_id)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [report.id, report.category, report.module, cleanDesc, corr, input.actor, incident.id],
        );
        await tx.query(
          `insert into incident_updates (id, incident_id, status, note, actor)
           values ($1,$2,'detected','Laporan masalah diterima dan disanitasi.',$3)`,
          [`iupd-${crypto.randomUUID()}`, incident.id, input.actor],
        );
      });
    }
    await storeRepo.addAudit(input.actor, 'INCIDENT_REPORTED', incident.id, `${incident.severity} ${incident.module}`);
    return { report, incident };
  },

  async updateIncident(input: {
    id: string;
    status: IncidentStatus;
    note: string;
    assignedTo?: string;
    rootCause?: string;
    mitigation?: string;
    actor: string;
  }): Promise<{ ok: true; incident: SystemIncidentRecord } | { ok: false; status: number; error: string }> {
    const now = new Date().toISOString();
    const note = sanitizeText(input.note, 500);
    const sql = await getReadyPgSql();
    if (!sql) {
      const s = readLocalOps();
      const row = s.incidents.find((i) => i.id === input.id);
      if (!row) return { ok: false, status: 404, error: 'Insiden tidak ditemukan.' };
      row.status = input.status;
      if (input.assignedTo !== undefined) row.assigned_to = sanitizeText(input.assignedTo, 80);
      if (input.rootCause !== undefined) row.root_cause = sanitizeText(input.rootCause, 500);
      if (input.mitigation !== undefined) row.mitigation = sanitizeText(input.mitigation, 500);
      row.updated_at = now;
      s.incidentUpdates.unshift({
        id: `iupd-${crypto.randomUUID()}`,
        incident_id: row.id,
        status: input.status,
        note: note || `Status diubah ke ${input.status}`,
        actor: input.actor,
        created_at: now,
      });
      writeLocalOps(s);
      await storeRepo.addAudit(input.actor, 'INCIDENT_UPDATED', row.id, `status=${input.status}`);
      return { ok: true, incident: row };
    }

    await ensureOpsSchema(sql);
    const existing = (await sql.query('select * from system_incidents where id = $1 limit 1', [input.id])) as Array<Record<string, unknown>>;
    if (!existing[0]) return { ok: false, status: 404, error: 'Insiden tidak ditemukan.' };
    await sql.transaction(async (tx) => {
      await tx.query(
        `update system_incidents set status = $2,
            assigned_to = coalesce($3, assigned_to),
            root_cause = coalesce($4, root_cause),
            mitigation = coalesce($5, mitigation),
            updated_at = $6
          where id = $1`,
        [
          input.id,
          input.status,
          input.assignedTo !== undefined ? sanitizeText(input.assignedTo, 80) : null,
          input.rootCause !== undefined ? sanitizeText(input.rootCause, 500) : null,
          input.mitigation !== undefined ? sanitizeText(input.mitigation, 500) : null,
          now,
        ],
      );
      await tx.query(
        `insert into incident_updates (id, incident_id, status, note, actor) values ($1,$2,$3,$4,$5)`,
        [`iupd-${crypto.randomUUID()}`, input.id, input.status, note || `Status diubah ke ${input.status}`, input.actor],
      );
    });
    await storeRepo.addAudit(input.actor, 'INCIDENT_UPDATED', input.id, `status=${input.status}`);
    const row = existing[0];
    return {
      ok: true,
      incident: {
        ...(row as unknown as SystemIncidentRecord),
        status: input.status,
        assigned_to: input.assignedTo !== undefined ? sanitizeText(input.assignedTo, 80) : String(row.assigned_to ?? ''),
        root_cause: input.rootCause !== undefined ? sanitizeText(input.rootCause, 500) : String(row.root_cause ?? ''),
        mitigation: input.mitigation !== undefined ? sanitizeText(input.mitigation, 500) : String(row.mitigation ?? ''),
        created_at: asIsoStr(row.created_at),
        updated_at: now,
      },
    };
  },
};
