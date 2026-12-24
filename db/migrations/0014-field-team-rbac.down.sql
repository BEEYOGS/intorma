-- 0014 rollback - Kembalikan constraint role_key tanpa FIELD_TEAM.
-- Hanya aman bila tidak ada akun yang masih memakai role FIELD_TEAM.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'admin_account_roles'
  ) then
    if exists (
      select 1 from admin_account_roles where role_key = 'FIELD_TEAM'
    ) then
      raise exception 'Tidak bisa rollback 0014: masih ada akun dengan role FIELD_TEAM.';
    end if;
    alter table admin_account_roles
      drop constraint if exists admin_account_roles_role_key_check;
    alter table admin_account_roles
      add constraint admin_account_roles_role_key_check
      check (role_key in ('OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC'));
  end if;
end $$;

COMMIT;
