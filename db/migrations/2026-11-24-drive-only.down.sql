-- Rollback hanya mencabut pembatasan storage = 'drive'.
-- Kolom byte `data` sudah dihapus migrasi naik dan tidak bisa dikembalikan
-- dari skema; pulihkan dari backup jika benar-benar membutuhkan byte lama.
alter table uploads drop constraint if exists uploads_storage_drive_check;
