-- Rollback aman migrasi 0021: menolak bila sudah ada transaksi kas,
-- reservasi stok, aset, atau catatan kompetensi agar jejak audit aman.

BEGIN;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'cash_transactions')
     and exists (select 1 from cash_transactions limit 1) then
    raise exception 'Rollback 0021 ditolak: cash_transactions sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'assets')
     and exists (select 1 from assets limit 1) then
    raise exception 'Rollback 0021 ditolak: assets sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'stock_reservations')
     and exists (select 1 from stock_reservations limit 1) then
    raise exception 'Rollback 0021 ditolak: stock_reservations sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'employee_competencies')
     and exists (select 1 from employee_competencies limit 1) then
    raise exception 'Rollback 0021 ditolak: employee_competencies sudah berisi data.';
  end if;
end $$;

drop table if exists employee_competencies;
drop table if exists training_programs;
drop table if exists stock_reservations;
drop table if exists maintenance_tickets;
drop table if exists assets;
drop table if exists job_cost_entries;
drop table if exists cash_closings;
drop table if exists expense_requests;
drop table if exists cash_transactions;
drop table if exists cash_accounts;

COMMIT;
