-- Cabut kolom penolakan sesi admin. Cookie lama akan kembali berlaku
-- hingga token versi dinaikkan lagi oleh migrasi naik.
alter table admin_accounts drop column if exists updated_at;
alter table admin_accounts drop column if exists token_version;
alter table admin_accounts drop column if exists role;
alter table admin_accounts drop column if exists active;
