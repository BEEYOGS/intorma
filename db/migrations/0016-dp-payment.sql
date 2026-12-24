-- 0016 - Dukungan pembayaran bertahap / DP pada tabel orders (additive)

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) then
    alter table orders add column if not exists dp_amount integer not null default 0;
    alter table orders add column if not exists remaining_amount integer;
  end if;
end $$;

COMMIT;
