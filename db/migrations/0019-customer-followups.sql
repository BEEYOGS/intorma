-- 0019 - Jurnal follow-up pelanggan (customer_follow_ups).
--
-- Catatan hasil follow-up (terhubung / minat / tidak terjawab / tidak minat)
-- yang disimpan di server agar tidak hilang saat admin pindah perangkat.
-- Semua pernyataan aditif dan idempoten.

BEGIN;

create table if not exists customer_follow_ups (
  id text primary key,
  customer_wa text not null,
  outcome text not null check (outcome in ('terhubung', 'minat', 'tidak_terjawab', 'tidak_minat')),
  note text not null default '',
  next_follow_up_at timestamptz,
  created_by text not null default 'admin',
  created_at timestamptz not null default now()
);

create index if not exists customer_follow_ups_wa_created_idx
  on customer_follow_ups (customer_wa, created_at desc);

create index if not exists customer_follow_ups_next_idx
  on customer_follow_ups (next_follow_up_at)
  where next_follow_up_at is not null;

COMMIT;
