-- Seluruh cookie pelanggan lama menjadi valid kembali setelah kolom dihapus.
alter table customers drop column if exists token_version;
