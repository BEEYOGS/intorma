-- 0018 - Konvergensi skema order_messages + lampiran pada pesan percakapan pesanan.
--
-- SEJARAH PENYIMPANGAN: migrasi 0001 membuat `order_messages` dengan bentuk
-- lama (order_code, studio boolean, body, read_at) sedangkan kode runtime
-- memakai (sender, read_by_customer_at, read_by_studio_at) dan
-- `ensureNeonSchema()`. Database yang dibangun HANYA dari migrasi akan gagal
-- di `createOrderMessage` (`column "sender" does not exist`). Di produksi hal
-- ini tertutup oleh `ensureNeonSchema()`, jadi bentuk migrasi selama ini
-- berbohong.
--
-- Migrasi ini ADITIF: menambah kolom yang dipakai kode, mengisi ulang dari
-- kolom lama (backfill tanpa menimpa nilai baru), lalu menambah kolom
-- lampiran (metadata snapshot uploads; lampiran melekat pada PESAN).
--
-- Semua pernyataan aditif dan idempoten.

BEGIN;

-- Kolom runtime yang belum ada di bentuk 0001.
alter table order_messages add column if not exists sender text;
alter table order_messages add column if not exists read_by_customer_at timestamptz;
alter table order_messages add column if not exists read_by_studio_at timestamptz;

-- Backfill dari kolom lama hanya bila kolom lama memang ada. Database
-- produksi (bentuk runtime) tidak punya `studio`/`read_at`, jadi blok ini
-- dilewati di sana.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
  ) then
    execute 'update order_messages
                set sender = case when studio then ''studio'' else ''customer'' end
              where sender is null';
  end if;
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'order_messages' and column_name = 'read_at'
  ) and exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
  ) then
    execute 'update order_messages
                set read_by_studio_at = read_at
              where read_by_studio_at is null and read_at is not null and not studio';
    execute 'update order_messages
                set read_by_customer_at = read_at
              where read_by_customer_at is null and read_at is not null and studio';
  end if;
end $$;

-- Lampiran pesan: metadata snapshot dari tabel uploads (kode, nama, mime,
-- ukuran). Tetap terbaca walau berkasnya kemudian ditolak/dihapus.
alter table order_messages add column if not exists attachment_code text;
alter table order_messages add column if not exists attachment_name text;
alter table order_messages add column if not exists attachment_mime text;
alter table order_messages add column if not exists attachment_size bigint;

COMMIT;
