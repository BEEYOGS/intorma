-- 0016 rollback - Lepas kolom pembayaran DP pada tabel orders.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) then
    alter table orders drop column if exists dp_amount;
    alter table orders drop column if exists remaining_amount;
  end if;
end $$;

COMMIT;
