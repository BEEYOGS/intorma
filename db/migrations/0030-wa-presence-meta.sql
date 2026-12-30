-- Status online/terakhir dilihat di kontak WA + metadata pesan (bintang, semat,
-- reaksi, dan status centang read receipt WhatsApp) tanpa mengubah skema
-- tabel chat inti yang dijaga oleh tes paritas.
alter table wa_contacts add column if not exists last_seen_at timestamptz;
alter table wa_contacts add column if not exists presence_state text not null default '';
alter table wa_contacts add column if not exists presence_updated_at timestamptz;

create table if not exists wa_message_meta (
  message_id text primary key,
  conversation_id text not null,
  wa_message_id text not null default '',
  starred boolean not null default false,
  pinned boolean not null default false,
  reaction text not null default '',
  receipt_status text not null default '',
  receipt_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists wa_message_meta_conv_idx
  on wa_message_meta (conversation_id);
create index if not exists wa_message_meta_wa_id_idx
  on wa_message_meta (wa_message_id)
  where wa_message_id <> '';
