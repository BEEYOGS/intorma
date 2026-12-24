-- 0014 - Tambah role FIELD_TEAM pada RBAC admin (additive)
--
-- Memperluas check constraint admin_account_roles.role_key agar mendukung
-- role FIELD_TEAM (Tim Lapangan) tanpa mengubah akun atau role yang sudah ada.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'admin_account_roles'
  ) then
    alter table admin_account_roles
      drop constraint if exists admin_account_roles_role_key_check;
    alter table admin_account_roles
      add constraint admin_account_roles_role_key_check
      check (role_key in ('OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'));
  end if;
end $$;

COMMIT;
