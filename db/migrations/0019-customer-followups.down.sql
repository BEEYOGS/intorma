-- 0019 rollback - Hapus tabel jurnal follow-up pelanggan.
-- Menghapus tabel membuang catatan follow-up yang sudah dibuat; data pesanan
-- dan pelanggan tidak tersentuh.

BEGIN;

drop index if exists customer_follow_ups_next_idx;
drop index if exists customer_follow_ups_wa_created_idx;
drop table if exists customer_follow_ups;

COMMIT;
