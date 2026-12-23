-- Kembalikan skema ke kondisi 0012 (tanpa penanda dedupe event webhook).
-- Menghapus tabel `webhook_events` membuang catatan event yang sudah diproses;
-- data pesanan/pembayaran tidak tersentuh. Bila tabel dihapus, replay event
-- lama kembali diproses (settlement tetap idempoten), jadi rollback aman untuk
-- data uang.

BEGIN;
drop table if exists webhook_events;
COMMIT;
