-- 0007 â€” Penyimpanan rate limit bersama (anti brute-force yang benar-benar bekerja)
--
-- MASALAH YANG DIPERBAIKI: seluruh limiter di `server/lib/rate-limit.ts`
-- memakai MemoryStore bawaan `express-rate-limit`. Di Vercel, satu permintaan
-- bisa dilayani instance mana pun, dan instance daur ulang kapan saja. Artinya
-- hitungan percobaan login hidup hanya di SATU instance: penyerang cukup
-- mengulang permintaan sampai jatuh ke instance berbeda dan batas 20 percobaan
-- per 15 menit praktis tidak pernah tercapai. Perilaku ini sudah tercatat di
-- docs/architecture/current-state.md sebagai cacat yang belum diperbaiki.
--
-- Migrasi ini ADITIF: hanya menambah satu tabel. Tidak menghapus/mengubah
-- apa pun, sehingga kode lama tetap berjalan walau migrasi ini belum jalan
-- (store bersama dipakai hanya bila DATABASE_URL tersedia; kalau tidak,
-- limiter jatuh kembali ke MemoryStore dan TETAP berfungsi).
--
-- Kenapa satu tabel, bukan satu tabel per limiter: key sudah memuat prefiks
-- limiter (`rl:auth:<ip>`), jadi tabel ini melayani semua preset. Ini menjaga
-- penyimpanan tetap satu round-trip per request.

BEGIN;

create table if not exists rate_limit_hits (
  -- Kunci gabungan prefiks limiter + identitas klien.
  key text primary key,
  -- Jumlah permintaan dalam jendela berjalan.
  hits integer not null default 0,
  -- Batas waktu jendela; setelah ini hitungan dianggap baru.
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

-- Pemeliharaan: baris kedaluwarsa dibersihkan berkala oleh query di
-- server/lib/rate-limit-store.ts, bukan oleh cron, supaya tidak butuh secret.
create index if not exists rate_limit_hits_reset_at_idx
  on rate_limit_hits (reset_at);

COMMIT;
