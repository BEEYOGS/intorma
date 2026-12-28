-- Rollback aman migrasi 0019: menolak bila sudah ada histori konfigurasi
-- atau aturan UMK yang tersimpan agar data audit tidak hilang tanpa sengaja.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'config_versions'
  ) and exists (select 1 from config_versions limit 1) then
    raise exception 'Rollback 0019 ditolak: config_versions sudah berisi data histori.';
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'wage_minimum_rules'
  ) and exists (select 1 from wage_minimum_rules limit 1) then
    raise exception 'Rollback 0019 ditolak: wage_minimum_rules sudah berisi data aturan upah.';
  end if;
end $$;

drop table if exists config_approvals;
drop table if exists config_change_requests;
drop table if exists config_publish_events;
drop table if exists config_audit_logs;
drop table if exists config_versions;
drop table if exists config_definitions;
drop table if exists wage_minimum_rules;

COMMIT;
