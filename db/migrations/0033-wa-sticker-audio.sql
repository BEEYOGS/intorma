-- Migrasi 0033: Penyimpanan audio untuk Stiker Suara WhatsApp (studio & webhook).
-- Tetap di luar CHAT_TABLES agar parity skema inti tetap terjaga.
create table if not exists wa_sticker_audio (
  message_id text primary key,
  conversation_id text not null,
  wa_message_id text not null default '',
  audio_mime text not null default 'audio/ogg',
  audio_data text not null,
  audio_size integer not null default 0,
  duration_sec integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists wa_sticker_audio_conv_idx
  on wa_sticker_audio (conversation_id);
create index if not exists wa_sticker_audio_wa_id_idx
  on wa_sticker_audio (wa_message_id)
  where wa_message_id <> '';
