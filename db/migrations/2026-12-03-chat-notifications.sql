-- Fase 1 (chat & pusat notifikasi). Sepenuhnya aditif: tidak ada tabel atau kolom
-- lama yang diubah/dihapus, jadi build sebelumnya tetap berjalan.

-- Satu percakapan langsung diidentifikasi direct_key kanonik, sehingga dua request
-- paralel tidak bisa membuat dua percakapan untuk pasangan yang sama.
create table if not exists conversations (
  id bigserial primary key,
  kind text not null default 'direct' check (kind in ('direct', 'group')),
  direct_key text,
  subject text not null default '',
  created_at timestamptz not null default now(),
  -- Diperbarui setiap pesan; daftar percakapan diurutkan dari sini.
  last_message_at timestamptz
);

create unique index if not exists conversations_direct_key_unique
  on conversations(direct_key) where direct_key is not null;
create index if not exists conversations_last_message_idx
  on conversations(last_message_at desc nulls last);

create table if not exists conversation_participants (
  conversation_id bigint not null references conversations(id) on delete cascade,
  participant_kind text not null check (participant_kind in ('customer', 'admin')),
  participant_id int not null,
  display_name text not null default '',
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  muted_until timestamptz,
  last_seen_at timestamptz,
  typing_until timestamptz,
  primary key (conversation_id, participant_kind, participant_id)
);

create index if not exists conversation_participants_lookup_idx
  on conversation_participants(participant_kind, participant_id);

create table if not exists messages (
  id bigserial primary key,
  conversation_id bigint not null references conversations(id) on delete cascade,
  sender_kind text not null check (sender_kind in ('customer', 'admin')),
  sender_id int not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  read_at timestamptz,
  client_request_id uuid
);

create index if not exists messages_conversation_idx
  on messages(conversation_id, id desc);
create unique index if not exists messages_client_request_unique
  on messages(conversation_id, sender_kind, sender_id, client_request_id)
  where client_request_id is not null;

-- Pusat notifikasi; dedupe_key mencegah notifikasi ganda dari webhook yang diulang.
create table if not exists app_notifications (
  id bigserial primary key,
  recipient_kind text not null check (recipient_kind in ('customer', 'admin')),
  recipient_id int not null,
  category text not null,
  title text not null,
  body text not null default '',
  href text not null default '/',
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create unique index if not exists app_notifications_dedupe_unique
  on app_notifications(recipient_kind, recipient_id, dedupe_key)
  where dedupe_key is not null;
create index if not exists app_notifications_inbox_idx
  on app_notifications(recipient_kind, recipient_id, read_at, id desc);

create table if not exists notification_preferences (
  recipient_kind text not null check (recipient_kind in ('customer', 'admin')),
  recipient_id int not null,
  push_enabled boolean not null default true,
  chat_push boolean not null default true,
  order_push boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (recipient_kind, recipient_id)
);

-- Push dulu hanya untuk admin; kolom baru menambah dukungan pelanggan tanpa
-- mengubah baris lama (admin_id tetap dipakai, customer_id mulai null).
alter table web_push_subscriptions add column if not exists customer_id int references customers(id) on delete cascade;
alter table web_push_subscriptions add column if not exists last_seen_at timestamptz;

create index if not exists web_push_subscriptions_customer_idx
  on web_push_subscriptions(customer_id) where customer_id is not null;

alter table web_push_subscriptions drop constraint if exists web_push_subscriptions_owner_check;
alter table web_push_subscriptions add constraint web_push_subscriptions_owner_check
  check (admin_id is null or customer_id is null);
