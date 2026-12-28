-- Rollback aman migrasi 0022: menolak bila sudah ada multi-SPK, rule, atau custom field.

BEGIN;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'work_orders')
     and exists (select 1 from work_orders limit 1) then
    raise exception 'Rollback 0022 ditolak: work_orders sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'business_rules')
     and exists (select 1 from business_rules limit 1) then
    raise exception 'Rollback 0022 ditolak: business_rules sudah berisi data.';
  end if;
end $$;

drop table if exists workflow_versions;
drop table if exists workflow_definitions;
drop table if exists business_rules;
drop table if exists custom_field_values;
drop table if exists custom_field_definitions;
drop table if exists work_orders;
drop table if exists order_items;

COMMIT;
