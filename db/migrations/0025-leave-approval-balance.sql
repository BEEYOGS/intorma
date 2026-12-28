-- 0025 - Alur keputusan cuti + saldo cuti tahunan per karyawan (aditif & idempoten).
--
-- Menambah kolom catatan keputusan pada leave_requests dan tabel leave_balances
-- untuk jatah cuti tahunan (entitlement + carryover). Pemakaian cuti dihitung
-- dari leave_requests berstatus approved sehingga tidak ada saldo ganda.

BEGIN;

alter table leave_requests add column if not exists decision_note text not null default '';

create table if not exists leave_balances (
  id text primary key,
  employee_id text not null references employees(id),
  year integer not null check (year >= 2000 and year <= 2100),
  entitlement_days integer not null check (entitlement_days >= 0 and entitlement_days <= 365),
  carryover_days integer not null default 0 check (carryover_days >= 0 and carryover_days <= 365),
  note text not null default '',
  updated_by text not null,
  updated_at timestamptz not null default now(),
  unique (employee_id, year)
);

create index if not exists idx_leave_requests_emp_status_year
  on leave_requests (employee_id, status, leave_type, start_date);

COMMIT;
