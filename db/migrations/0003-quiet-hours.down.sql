-- Rollback 0003 — jam tenang.
--
-- Kehilangan: pengaturan jam tenang semua penerima kembali ke default (mati).
-- Notifikasi push tetap berjalan seperti sebelum migrasi, jadi rollback ini
-- tidak menghilangkan notifikasi apa pun — hanya preferensinya.
--
-- Catatan: kolom dibiarkan ada tetapi kembali ke default kecuali dihapus.
-- Dihapus di sini agar skema benar-benar kembali ke 0002.
--
-- Ditulis sebagai satu baris per statement agar terbaca oleh penjaga pola
-- destruktif di scripts/db-migrate.mjs.

alter table notification_preferences drop column if exists timezone;
alter table notification_preferences drop column if exists quiet_end;
alter table notification_preferences drop column if exists quiet_start;
alter table notification_preferences drop column if exists quiet_hours_enabled;
