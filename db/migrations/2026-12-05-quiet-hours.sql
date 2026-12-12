-- Jam tenang (notifikasi senyap di malam hari). Aditif dan idempoten: kolom
-- baru punya default aman (fitur MATI), jadi perilaku lama tidak berubah dan
-- build sebelumnya tetap berjalan.

alter table notification_preferences
  add column if not exists quiet_hours_enabled boolean not null default false;

-- Waktu lokal pengguna dalam format "HH:MM" (24 jam). Disimpan sebagai text
-- agar tidak bergantung pada zona waktu server; offset dipakai terpisah.
alter table notification_preferences
  add column if not exists quiet_start text not null default '22:00';

alter table notification_preferences
  add column if not exists quiet_end text not null default '07:00';

-- Menit offset dari UTC (mis. WIB = 420). NULL = belum diketahui, dan jam
-- tenang sengaja TIDAK berlaku tanpa offset yang valid agar tidak salah blokir.
alter table notification_preferences
  add column if not exists quiet_offset_minutes integer;

-- Jaga agar nilai rusak tidak masuk lewat jalur mana pun.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'notification_preferences_quiet_format'
  ) then
    alter table notification_preferences
      add constraint notification_preferences_quiet_format
      check (
        quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and (quiet_offset_minutes is null or (quiet_offset_minutes between -840 and 840))
      );
  end if;
end $$;
