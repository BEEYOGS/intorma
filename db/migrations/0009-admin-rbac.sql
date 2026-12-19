-- 0009 - Fondasi RBAC admin (additive)
--
-- Menambah pemetaan role per akun admin tanpa mengubah tabel admin_accounts.
-- Token/sesi admin yang sudah ada tetap berlaku. Akun admin aktif yang ada
-- dipetakan ke OWNER agar perilaku lama (akses penuh) tidak berubah.

BEGIN;

create table if not exists admin_account_roles (
  account_id integer not null,
  role_key text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, role_key),
  constraint admin_account_roles_role_key_check
    check (role_key in ('OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC'))
);

create index if not exists admin_account_roles_role_key_idx
  on admin_account_roles (role_key);

-- Seed aman: akun admin aktif lama menjadi OWNER bila belum punya role.
-- Dijalankan hanya bila tabel admin_accounts sudah ada.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'admin_accounts'
  ) then
    insert into admin_account_roles (account_id, role_key)
    select a.id, 'OWNER'
    from admin_accounts a
    where a.active = true
      and not exists (
        select 1 from admin_account_roles r where r.account_id = a.id
      );
  end if;
end $$;

COMMIT;
