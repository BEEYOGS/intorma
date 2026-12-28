-- Rollback migrasi 0025: menolak bila sudah ada keputusan cuti atau saldo khusus.
do $$
begin
  if exists (select 1 from leave_requests where status <> 'pending' or decision_note <> '') then
    raise exception 'Rollback 0025 ditolak: sudah ada keputusan cuti yang tercatat.';
  end if;
  if exists (select 1 from leave_balances) then
    raise exception 'Rollback 0025 ditolak: sudah ada saldo cuti karyawan.';
  end if;
end $$;

drop index if exists idx_leave_requests_emp_status_year;
drop table if exists leave_balances;
alter table leave_requests drop column if exists decision_note;
