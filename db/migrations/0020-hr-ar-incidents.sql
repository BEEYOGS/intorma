-- 0020 - HR/Absensi/Payroll Periods, Penagihan/AR, dan System Incidents (Blueprint v4, aditif)
--
-- Menambah tabel operasional tanpa mengubah/menghapus tabel existing:
-- employees, attendance_events (append-only), attendance_adjustments,
-- leave_requests, overtime_requests, payroll_periods,
-- collection_cases, collection_activities,
-- system_incidents, incident_updates, user_issue_reports.

BEGIN;

create table if not exists employees (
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
  created_by text not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists employees_active_regency_idx on employees (active, regency_code);

create table if not exists attendance_events (
  id text primary key,
  employee_id text not null references employees(id),
  event_type text not null check (event_type in ('clock_in', 'clock_out')),
  event_at timestamptz not null,
  source text not null default 'app',
  note text not null default '',
  recorded_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists attendance_events_emp_time_idx on attendance_events (employee_id, event_at desc);

create table if not exists attendance_adjustments (
  id text primary key,
  employee_id text not null references employees(id),
  original_event_id text references attendance_events(id),
  event_type text not null check (event_type in ('clock_in', 'clock_out')),
  adjusted_event_at timestamptz not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by text not null,
  approved_by text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists leave_requests (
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
  decided_at timestamptz,
  constraint leave_requests_dates_check check (end_date >= start_date)
);

create table if not exists overtime_requests (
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
);

create index if not exists overtime_requests_emp_date_idx on overtime_requests (employee_id, work_date desc);

create table if not exists payroll_periods (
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
);

create table if not exists collection_cases (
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
);

create table if not exists collection_activities (
  id text primary key,
  case_id text not null references collection_cases(id),
  order_code text not null,
  channel text not null check (channel in ('wa', 'call', 'email', 'visit', 'internal')),
  outcome text not null default '',
  promise_date date,
  note text not null default '',
  actor text not null,
  created_at timestamptz not null default now()
);

create index if not exists collection_activities_order_idx on collection_activities (order_code, created_at desc);

create table if not exists system_incidents (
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
);

create index if not exists system_incidents_status_sev_idx on system_incidents (status, severity, updated_at desc);

create table if not exists incident_updates (
  id text primary key,
  incident_id text not null references system_incidents(id),
  status text not null,
  note text not null,
  actor text not null,
  created_at timestamptz not null default now()
);

create table if not exists user_issue_reports (
  id text primary key,
  category text not null default 'bug',
  module text not null default 'general',
  description text not null,
  correlation_id text not null default '',
  reported_by text not null,
  incident_id text references system_incidents(id),
  created_at timestamptz not null default now()
);

COMMIT;
