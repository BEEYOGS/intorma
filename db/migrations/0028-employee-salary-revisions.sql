-- 0028 - Revisi gaji berkala per karyawan (aditif & idempoten).
--
-- Menyimpan revisi gaji pokok & tunjangan dengan tanggal efektif. Payroll
-- preview memakai revisi terbaru yang efektif pada/sebelum tanggal acuan
-- periode (YYYY-MM-28); bila tidak ada, memakai data master karyawan.
-- Satu baris per (employee_id, effective_date) agar revisi di tanggal sama
-- memperbarui baris (upsert).

BEGIN;

create table if not exists employee_salary_revisions (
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
);

create index if not exists idx_employee_salary_revisions_emp_date
  on employee_salary_revisions (employee_id, effective_date desc);

COMMIT;
