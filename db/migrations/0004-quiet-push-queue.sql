-- 0004 — Antrean push yang ditahan jam tenang
--
-- Aditif saja: membuat satu tabel baru. Tidak ada kolom lama yang diubah dan
-- tidak ada data yang dipindahkan.
--
-- Latar belakang: jam tenang (0003) menahan push, tetapi setelah jam tenang
-- berakhir tidak ada yang mengirimnya. Akibatnya notifikasi yang jatuh di malam
-- hari hilang selamanya. Tabel ini menyimpan yang tertahan sampai boleh dikirim.
--
-- Kunci (recipient_type, recipient_ref, tag) mencegah antrean berubah menjadi
-- puluhan notifikasi: perubahan status berulang untuk pesanan yang sama hanya
-- memperbarui entri yang sudah ada dan menaikkan `suppressed_count`.
create table if not exists quiet_push_queue (
  id bigserial primary key,
  recipient_type text not null check (recipient_type in ('admin', 'customer')),
  recipient_ref text not null,
  title text not null,
  body text not null,
  url text not null default '/',
  tag text not null default 'in-torma',
  suppressed_count int not null default 1,
  attempts int not null default 0,
  next_attempt_at timestamptz not null,
  created_at timestamptz not null default now()
);

create unique index if not exists quiet_push_queue_key_idx
  on quiet_push_queue (recipient_type, recipient_ref, tag);

create index if not exists quiet_push_queue_due_idx
  on quiet_push_queue (next_attempt_at);
