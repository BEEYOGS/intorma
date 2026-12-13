-- 0006 — Lampiran pesan chat + konvergensi dua bentuk chat_messages
--
-- SEJARAH PENYIMPANGAN: migrasi 0002 membuat `chat_messages` dengan
-- `conversation_id text` (referensi ke `conversations`) dan kolom
-- `sender_role`/`sender_key`, sedangkan kode sejak c90834a memakai tabel
-- `chat_conversations` (uuid) + kolom `sender`/`sender_name`. Pemasangan lama
-- bisa memegang salah satu bentuk; database yang dibangun HANYA dari migrasi
-- akan patah di `createChatMessage` (FK melanggar, NOT NULL sender_role, dan
-- klausa `on conflict (conversation_id, client_message_id)` tidak menemukan
-- indeks yang cocok).
--
-- Migrasi ini ADITIF: menambah tabel chat_conversations* + kolom lampiran,
-- melonggarkan `sender_role` (drop not null), dan melepas FK lama
-- `chat_messages -> conversations` yang melarang id uuid. `conversation_id`
-- sengaja TIDAK di-cast (altered type dilarang oleh protokol); perbedaan
-- text/uuid antara jalur migrasi dan skema segar runtime dijaga eksplisit di
-- server/chat-schema-parity.test.ts.
--
-- Lampiran melekat pada PESAN, bukan pesanan: kolom attachment_* menyimpan
-- metadata snapshot dari tabel `uploads` (kode, nama, mime, ukuran) supaya
-- pesan tetap terbaca walau berkasnya kemudian ditolak/dihapus.

BEGIN;

create table if not exists chat_conversations (
  id uuid primary key,
  customer_wa text not null unique,
  customer_name text not null default '',
  subject text not null default '',
  status text not null default 'open' check (status in ('open', 'closed')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_conversations_recent_idx
  on chat_conversations (last_message_at desc);

create table if not exists chat_conversation_members (
  conversation_id uuid not null references chat_conversations (id) on delete cascade,
  member_type text not null check (member_type in ('customer', 'studio')),
  member_ref text not null,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, member_type, member_ref)
);

alter table chat_messages add column if not exists sender text;
alter table chat_messages add column if not exists sender_name text not null default '';
alter table chat_messages add column if not exists sender_role text not null default '';
alter table chat_messages add column if not exists sender_key text not null default '';
alter table chat_messages add column if not exists attachment_code text;
alter table chat_messages add column if not exists attachment_name text;
alter table chat_messages add column if not exists attachment_mime text;
alter table chat_messages add column if not exists attachment_size bigint;

-- Insert bentuk baru tidak mengisi sender_role (0002: not null tanpa
-- default). Melonggarkan constraint bersifat aditif (aman untuk data lama).
alter table chat_messages alter column sender_role drop not null;

-- FK 0002 (chat_messages -> conversations) melarang id uuid dari
-- chat_conversations. Lepaskan HANYA jika FK itu benar-benar ada.
do $do$
begin
  if exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_class r on r.oid = c.confrelid
    where c.contype = 'f'
      and t.relname = 'chat_messages'
      and r.relname = 'conversations'
  ) then
    alter table chat_messages drop constraint chat_messages_conversation_id_fkey;
  end if;
end
$do$;

-- Kunci idempotensi yang benar-benar dipakai createChatMessage
-- (on conflict (conversation_id, client_message_id) where ... is not null).
create unique index if not exists chat_messages_client_key
  on chat_messages (conversation_id, client_message_id)
  where client_message_id is not null;

COMMIT;
