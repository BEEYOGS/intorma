-- Rollback Fase 5. DESTRUKTIF: menghapus preferensi pengguna yang sudah disimpan
-- dan label perangkat. Jalankan hanya dengan `--confirm-backup` setelah backup
-- segar, dan hanya bila kode yang memakai kolom ini sudah tidak dipakai.
-- Tidak menghapus baris notifikasi apa pun.

drop index if exists app_notifications_recipient_idx;

alter table web_push_subscriptions drop column if exists platform;
alter table web_push_subscriptions drop column if exists device_label;

alter table app_notifications drop column if exists archived_at;

alter table notification_preferences drop column if exists security_push;
alter table notification_preferences drop column if exists announcement_push;
alter table notification_preferences drop column if exists show_message_preview;
