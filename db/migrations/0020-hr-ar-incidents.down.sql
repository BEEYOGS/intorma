-- Rollback aman migrasi 0020: menolak bila sudah ada data karyawan, absensi,
-- payroll periode, penagihan, atau insiden agar catatan audit tidak terhapus.

BEGIN;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'employees')
     and exists (select 1 from employees limit 1) then
    raise exception 'Rollback 0020 ditolak: tabel employees sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'attendance_events')
     and exists (select 1 from attendance_events limit 1) then
    raise exception 'Rollback 0020 ditolak: tabel attendance_events sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'collection_cases')
     and exists (select 1 from collection_cases limit 1) then
    raise exception 'Rollback 0020 ditolak: tabel collection_cases sudah berisi data.';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'system_incidents')
     and exists (select 1 from system_incidents limit 1) then
    raise exception 'Rollback 0020 ditolak: tabel system_incidents sudah berisi data.';
  end if;
end $$;

drop table if exists user_issue_reports;
drop table if exists incident_updates;
drop table if exists system_incidents;
drop table if exists collection_activities;
drop table if exists collection_cases;
drop table if exists payroll_periods;
drop table if exists overtime_requests;
drop table if exists leave_requests;
drop table if exists attendance_adjustments;
drop table if exists attendance_events;
drop table if exists employees;

COMMIT;
