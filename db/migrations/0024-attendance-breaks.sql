-- Migrasi 0024: Tambah jenis event absensi break_start & break_end (pelacakan istirahat aktual)
-- Bersifat aditif & idempoten.

alter table attendance_events drop constraint if exists attendance_events_event_type_check;
alter table attendance_events
  add constraint attendance_events_event_type_check
  check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'));

alter table attendance_adjustments drop constraint if exists attendance_adjustments_event_type_check;
alter table attendance_adjustments
  add constraint attendance_adjustments_event_type_check
  check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'));
