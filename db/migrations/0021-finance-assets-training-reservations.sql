-- 0021 - Kas/Biaya/Job Costing, Aset & Maintenance Mesin, Reservasi Stok SPK,
-- serta Training & Kompetensi Karyawan (Blueprint v4 Gelombang 3, aditif).
-- Semua pernyataan aditif dan idempoten.

BEGIN;

create table if not exists cash_accounts (
  id text primary key,
  code text unique not null,
  name text not null,
  account_type text not null check (account_type in ('cash', 'petty_cash', 'bank', 'gateway')),
  opening_balance bigint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists cash_transactions (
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
);

create index if not exists cash_transactions_acc_date_idx on cash_transactions (account_id, tx_date desc);

create table if not exists expense_requests (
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
);

create table if not exists cash_closings (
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
);

create table if not exists job_cost_entries (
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
);

create index if not exists job_cost_entries_order_idx on job_cost_entries (order_code, created_at desc);

create table if not exists assets (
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
);

create table if not exists maintenance_tickets (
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
);

create table if not exists stock_reservations (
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
);

create index if not exists stock_reservations_item_status_idx on stock_reservations (inventory_item_id, status);
create index if not exists stock_reservations_order_idx on stock_reservations (order_code);

create table if not exists training_programs (
  id text primary key,
  code text unique not null,
  title text not null,
  department text not null default 'Umum',
  duration_hours integer not null default 4 check (duration_hours >= 1),
  target_level text not null default 'L2' check (target_level in ('L1', 'L2', 'L3', 'L4')),
  mentor text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists employee_competencies (
  id text primary key,
  employee_id text not null,
  competency_name text not null,
  machine_or_area text not null default '',
  level text not null check (level in ('L0', 'L1', 'L2', 'L3', 'L4')),
  assessed_by text not null,
  assessed_at timestamptz not null default now(),
  evidence_note text not null default '',
  expires_at date
);

create index if not exists employee_competencies_emp_idx on employee_competencies (employee_id, assessed_at desc);

COMMIT;
