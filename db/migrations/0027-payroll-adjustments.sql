-- 0027 - Komponen penyesuaian payroll manual per karyawan/periode (aditif & idempoten).
--
-- Menyimpan bonus, komisi, pendapatan lain, potongan pekerja (BPJS, PPh, kasbon,
-- potongan lain), serta beban pemberi kerja (BPJS pemberi kerja/beban lain) yang
-- dipakai generatePayrollPreview. Satu baris per (employee_id, period_key, kind)
-- agar tidak ada hitung ganda; nominal selalu integer rupiah > 0.

BEGIN;

create table if not exists payroll_adjustments (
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
);

create index if not exists idx_payroll_adjustments_period_emp
  on payroll_adjustments (period_key, employee_id);

COMMIT;
