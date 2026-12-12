-- Rollback 0001 — baseline.
--
-- TIDAK menghapus tabel apa pun. Baseline mencatat skema yang sudah ada di
-- produksi sebelum runner ini diperkenalkan; menjalankannya berarti menghapus
-- seluruh data pesanan/pelanggan, yang jelas bukan tujuan rollback untuk
-- perubahan kosmetik semacam ini.
--
-- Yang dilakukan: melepas catatan versi 0001 saja, supaya migrasi berikutnya
-- bisa dihitung dari titik awal yang bersih bila baseline perlu diulang.
-- Tabel tetap utuh dan aplikasi tetap berjalan (ensureNeonSchema idempoten).

delete from schema_migrations where version = '0001';
