-- 0002 — Chat pelanggan ↔ studio
--
-- Skema chat pertama di repo ini. Sebelumnya percakapan hanya bisa menempel
-- pada satu pesanan (`order_messages`); tidak ada wadah percakapan antar-orang.
--
-- Keputusan desain:
--  * `conversations` memakai `kind` agar nanti bisa menampung jenis lain tanpa
--    migrasi baru; untuk sekarang hanya 'direct'.
--  * `conversation_members` memisahkan identitas dari percakapan sehingga
--    otorisasi dapat diperiksa per anggota, bukan per tebakan header.
--  * `chat_messages` menyimpan `client_message_id` unik per pengirim supaya
--    pengiriman ulang (tombol kirim ditekan dua kali, jaringan putus) tidak
--    menghasilkan pesan ganda.
--  * Tidak ada kolom `sender_wa` yang dipercaya dari klien: pengirim adalah
--    anggota percakapan, ditentukan server.
--
-- Semua pernyataan aditif dan idempoten.

create table if not exists conversations (
  id text primary key,
  kind text not null default 'direct',
  subject text not null default '',
  order_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz,
  -- Arsip: percakapan tetap ada, hanya tidak muncul di daftar aktif.
  archived_at timestamptz
);

create index if not exists conversations_order_idx on conversations (order_code);
create index if not exists conversations_recent_idx on conversations (last_message_at desc nulls last);

create table if not exists conversation_members (
  conversation_id text not null references conversations (id) on delete cascade,
  -- 'studio' untuk admin, 'customer' untuk pelanggan.
  role text not null,
  -- Nomor WA pelanggan (ternormalisasi) atau id admin; kosong untuk studio umum.
  member_key text not null default '',
  display_name text not null default '',
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, role, member_key)
);

create index if not exists conversation_members_member_idx
  on conversation_members (role, member_key);

create table if not exists chat_messages (
  id bigserial primary key,
  conversation_id text not null references conversations (id) on delete cascade,
  sender_role text not null,
  sender_key text not null default '',
  body text not null,
  -- Idempotensi: id yang dibuat klien, unik per (percakapan, pengirim).
  client_message_id text,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

-- Indeks utama: paginasi per percakapan, terbaru dulu.
create index if not exists chat_messages_conversation_created_idx
  on chat_messages (conversation_id, created_at desc, id desc);

create unique index if not exists chat_messages_client_id_idx
  on chat_messages (conversation_id, sender_role, sender_key, client_message_id)
  where client_message_id is not null;

-- Untuk menghitung belum dibaca tanpa memindai seluruh tabel.
create index if not exists chat_messages_unread_idx
  on chat_messages (conversation_id, created_at)
  where deleted_at is null;
