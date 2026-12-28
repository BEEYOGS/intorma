-- Rollback migrasi 0023: menolak menghapus kolom bila sudah ada tautan akun aktif.
do $$
begin
  if exists (select 1 from employees where linked_username is not null and linked_username <> '') then
    raise exception 'Rollback 0023 ditolak: masih ada karyawan tertaut akun login di tabel employees.';
  end if;
end $$;

drop index if exists idx_employees_linked_username_unique;
alter table employees drop column if exists linked_username;
