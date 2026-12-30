-- Penyimpanan Snap / Status WhatsApp (milik studio & event masuk dari
-- status@broadcast) serta daftar penonton dari webhook message.ack GoWA.
-- Berada di luar blok tabel chat inti sehingga tes paritas skema tetap utuh.
create table if not exists wa_statuses (
  id text primary key,
  author_wa text not null default '',
  author_name text not null default '',
  is_own boolean not null default false,
  media_kind text not null default 'text',
  body text not null default '',
  bg_color text not null default '#111b21',
  text_color text not null default '#ffffff',
  media_url text not null default '',
  media_mime text not null default '',
  media_data text,
  viewers_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists wa_statuses_expires_idx
  on wa_statuses (expires_at desc);
