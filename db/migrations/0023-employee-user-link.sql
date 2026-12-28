-- Migrasi 0023: Tautan opsional akun login staf (admin_users.username) ke master karyawan
-- Bersifat aditif & idempoten agar staf dapat melakukan absensi mandiri in-app.

alter table employees add column if not exists linked_username text;

create unique index if not exists idx_employees_linked_username_unique
  on employees (lower(linked_username))
  where linked_username is not null and linked_username <> '';
