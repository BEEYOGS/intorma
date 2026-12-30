-- Sinkronisasi buku alamat & nama kontak WhatsApp (GoWA) tanpa mengubah skema
-- tabel chat yang dijaga oleh tes paritas.
create table if not exists wa_contacts (
  wa text primary key,
  jid text not null default '',
  display_name text not null default '',
  full_name text not null default '',
  push_name text not null default '',
  business_name text not null default '',
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists wa_contacts_display_name_idx
  on wa_contacts (display_name);
