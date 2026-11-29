-- Sesi pelanggan bisa dicabut tanpa menghapus data atau memaksa logout massal.
-- Kolom baru memakai default 0 agar seluruh cookie lama tetap valid sampai
-- password diubah atau "keluar dari semua perangkat" digunakan.
alter table customers add column if not exists token_version int not null default 0;

-- Rollback (hanya bila diperlukan, bersifat destruktif terhadap kolom ini):
-- alter table customers drop column if exists token_version;
