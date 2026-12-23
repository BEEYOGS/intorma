-- 0013 - Penanda dedupe event webhook (additive)
--
-- MASALAH YANG DIPERBAIKI: replay notifikasi webhook yang sah (tanda tangan
-- cocok) masih memicu pemrosesan ulang - status transaksi diperiksa ulang dan
-- settlement diproses lagi - karena tidak ada catatan event yang sudah
-- ditangani. `settleMidtransOrder` idempoten untuk uang, tetapi replay tetap
-- membebani gateway dan jalur pembayaran.
--
-- Satu baris per event `(provider, event_key)`. `event_key` diturunkan hanya
-- dari field yang dicakup tanda tangan Midtrans (`order_id`, `status_code`,
-- `gross_amount`), sehingga notifikasi status berbeda pada pesanan yang sama
-- tetap diproses. Tabel ini hanya menyimpan metadata event, bukan data
-- pelanggan/rahasia. Migrasi ini ADITIF: tidak mengubah tabel lain.

BEGIN;

create table if not exists webhook_events (
  provider text not null,
  event_key text not null,
  order_code text not null,
  order_id_used text not null default '',
  status_code text not null default '',
  transaction_status text not null default '',
  received_at timestamptz not null default now(),
  primary key (provider, event_key)
);

create index if not exists webhook_events_order_idx
  on webhook_events (order_code, received_at desc);

COMMIT;
