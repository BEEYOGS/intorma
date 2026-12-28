-- Rollback migrasi 0024: menolak kembali ke enum 2 nilai jika sudah ada event istirahat.
do $$
begin
  if exists (select 1 from attendance_events where event_type in ('break_start', 'break_end'))
     or exists (select 1 from attendance_adjustments where event_type in ('break_start', 'break_end')) then
    raise exception 'Rollback 0024 ditolak: masih ada riwayat event break_start/break_end.';
  end if;
end $$;

alter table attendance_events drop constraint if exists attendance_events_event_type_check;
alter table attendance_events
  add constraint attendance_events_event_type_check
  check (event_type in ('clock_in', 'clock_out'));

alter table attendance_adjustments drop constraint if exists attendance_adjustments_event_type_check;
alter table attendance_adjustments
  add constraint attendance_adjustments_event_type_check
  check (event_type in ('clock_in', 'clock_out'));
