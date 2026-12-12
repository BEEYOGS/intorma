-- Rollback jam tenang. DESTRUKTIF: menghapus jadwal jam tenang yang sudah
-- disimpan pengguna. Jalankan hanya dengan `--confirm-backup` setelah backup.
-- Tidak menyentuh notifikasi atau preferensi lain.

alter table notification_preferences drop constraint if exists notification_preferences_quiet_format;
alter table notification_preferences drop column if exists quiet_offset_minutes;
alter table notification_preferences drop column if exists quiet_end;
alter table notification_preferences drop column if exists quiet_start;
alter table notification_preferences drop column if exists quiet_hours_enabled;
