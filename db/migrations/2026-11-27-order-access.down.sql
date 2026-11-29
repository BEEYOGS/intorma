-- Kembali memakai kode pesanan harian sebagai akses publik (tidak disarankan).
-- Akses token lama tidak disimpan ulang setelah kolom dihapus.
drop index if exists orders_access_token_key;
alter table orders drop column if exists access_token;
