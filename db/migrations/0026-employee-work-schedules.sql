-- 0026 - Jadwal kerja khusus per karyawan (aditif & idempoten).
--
-- Satu baris per karyawan; bila ada, jadwal ini mengalahkan konfigurasi global
-- hr.shift_start_time / hr.shift_end_time / hr.break_duration_minutes /
-- hr.late_tolerance_minutes untuk perhitungan telat, pulang awal, dan tampilan
-- absensi mandiri karyawan tersebut.

BEGIN;

create table if not exists employee_work_schedules (
  employee_id text primary key references employees(id),
  shift_start_time text not null check (shift_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  shift_end_time text not null check (shift_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  break_duration_minutes integer not null default 90 check (break_duration_minutes >= 0 and break_duration_minutes <= 240),
  late_tolerance_minutes integer not null default 10 check (late_tolerance_minutes >= 0 and late_tolerance_minutes <= 60),
  updated_by text not null,
  updated_at timestamptz not null default now()
);

COMMIT;
