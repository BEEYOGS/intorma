-- Metadata manajemen obrolan ala WhatsApp Web (arsip, bisu, semat, penugasan
-- operator, tandai belum dibaca manual, favorit, dan label/list) di luar tabel
-- chat inti sehingga tes paritas skema tetap utuh.
create table if not exists wa_chat_meta (
  conversation_id text primary key,
  archived boolean not null default false,
  muted_until timestamptz,
  pinned boolean not null default false,
  assigned_to text not null default '',
  manual_unread boolean not null default false,
  favorite boolean not null default false,
  list_label text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists wa_chat_meta_archived_idx on wa_chat_meta (archived);
create index if not exists wa_chat_meta_favorite_idx on wa_chat_meta (favorite);
