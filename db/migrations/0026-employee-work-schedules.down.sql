-- Rollback migrasi 0026: menolak bila masih ada jadwal khusus karyawan.
do $$
begin
  if exists (select 1 from employee_work_schedules) then
    raise exception 'Rollback 0026 ditolak: masih ada jadwal kerja khusus karyawan.';
  end if;
end $$;

drop table if exists employee_work_schedules;
