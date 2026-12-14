-- 0008 â€” Pencabutan sesi admin (logout yang benar-benar mengakhiri sesi)
--
-- MASALAH YANG DIPERBAIKI: token admin adalah HMAC stateless yang berlaku 7
-- hari. `/api/admin/logout` hanya membalas `{ok:true}` tanpa menyentuh apa pun,
-- jadi token yang sudah bocor/dicuri dari perangkat yang lupa logout tetap
-- berlaku penuh sampai masa berlakunya habis. Ini TERBUKTI di server lokal:
-- login -> token dipakai (200) -> logout -> token yang SAMA masih 200.
--
-- Migrasi ini ADITIF: hanya menambah satu tabel. Token lama (yang belum
-- memiliki `jti`) tetap berlaku seperti sebelumnya, sehingga tidak ada
-- pengguna yang tiba-tiba terkunci saat migrasi berjalan.

BEGIN;

create table if not exists admin_sessions (
  -- Penanda unik per token; ikut ditandatangani, jadi tidak bisa ditukar.
  jti text primary key,
  actor text not null,
  -- Waktu token dibuat, untuk tampilan "sesi aktif" nanti.
  issued_at timestamptz not null default now(),
  -- Sama dengan `exp` di dalam token.
  expires_at timestamptz not null,
  -- Diisi saat logout. Baris tidak dihapus agar jejaknya tetap ada di audit.
  revoked_at timestamptz
);

create index if not exists admin_sessions_revoked_idx
  on admin_sessions (expires_at)
  where revoked_at is not null;

COMMIT;
