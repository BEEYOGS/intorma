-- 0001 — Baseline skema in.torma
--
-- Tujuan: mencatat bahwa skema berikut SUDAH ada di database produksi, yang
-- selama ini dibuat oleh `ensureNeonSchema()` di server/store.ts. Berkas ini
-- TIDAK menciptakan ulang tabel; ia hanya mendokumentasikan baseline supaya
-- migrasi berikutnya punya titik awal yang tercatat di `schema_migrations`.
--
-- Semua pernyataan di bawah idempoten dan aditif (`if not exists`), sehingga
-- menjalankannya pada database yang sudah berisi aman. Tabel: 21.
-- Index: 13.
--
-- Lihat docs/INTORMA_TECH_AUDIT.md F-1.

create table if not exists schema_migrations (
  version text primary key,
  checksum text not null,
  applied_at timestamptz not null default now(),
  applied_by text not null,
  statement_count int not null default 0,
  success boolean not null default true
);

-- Katalog layanan & opsinya.
create table if not exists services (
  id text primary key,
  name text not null,
  blurb text not null default '',
  price_from int not null default 0,
  days int not null default 3,
  sort int not null default 0,
  active boolean not null default true,
  pricing_mode text not null default 'flat',
  unit_label text not null default '',
  min_qty numeric(10,2) not null default 1,
  max_qty numeric(10,2) not null default 10000,
  category text not null default 'design',
  pricing_model text,
  min_price int not null default 0,
  round_to int not null default 0,
  min_area_m2 numeric(10,2) not null default 1,
  requires_file boolean not null default false,
  price_note text not null default ''
);

create table if not exists service_option_groups (
  id serial primary key,
  service_id text not null,
  label text not null,
  sort int not null default 0
);

create table if not exists service_options (
  id serial primary key,
  group_id int not null,
  value text not null,
  label text not null,
  price_delta int not null default 0,
  sort int not null default 0
);

-- Pesanan & keuangannya.
create table if not exists orders (
  id serial primary key,
  code text unique not null,
  name text not null,
  wa text not null,
  service_id text,
  service_label text,
  brief text not null,
  status text not null default 'menunggu',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists payments (
  id serial primary key,
  order_code text not null,
  amount int not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists order_code_counters (
  period text primary key,
  last_number int not null default 0
);

-- Pengaturan aplikasi & outbox WhatsApp.
create table if not exists app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists wa_outbox (
  id serial primary key,
  "to" text not null,
  body text not null,
  status text not null default 'pending',
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table wa_outbox add column if not exists chat_id text;
alter table wa_outbox add column if not exists idempotency_key text;

create unique index if not exists wa_outbox_idempotency_idx
  on wa_outbox (idempotency_key);

-- Konten: promo, ulasan, berkas.
create table if not exists promo_codes (
  id serial primary key,
  code text unique not null,
  percent int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id serial primary key,
  order_code text,
  name text not null default '',
  rating int not null default 5,
  body text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists uploads (
  id serial primary key,
  order_code text,
  file_id text,
  file_name text,
  created_at timestamptz not null default now()
);

create table if not exists audit_log (
  id serial primary key,
  actor text not null default 'system',
  action text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- Identitas.
create table if not exists admin_accounts (
  id serial primary key,
  username text unique not null,
  label text not null default '',
  password_hash text not null,
  role text not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists customers (
  id serial primary key,
  wa text unique not null,
  name text not null default '',
  created_at timestamptz not null default now()
);

-- Persediaan & pengadaan.
create table if not exists inventory_items (
  id serial primary key,
  name text not null,
  unit text not null default 'pcs',
  balance numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists inventory_items_name_ci_idx on inventory_items (lower(name));

create table if not exists inventory_movements (
  id serial primary key,
  item_id int not null,
  type text not null,
  qty numeric(12,2) not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists inventory_movements_created_idx on inventory_movements (created_at);
create index if not exists inventory_movements_item_idx on inventory_movements (item_id);

create table if not exists suppliers (
  id serial primary key,
  name text not null,
  contact text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists suppliers_name_ci_idx on suppliers (lower(name));

create table if not exists purchase_orders (
  id serial primary key,
  supplier_id int,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create index if not exists purchase_orders_status_created_idx on purchase_orders (status, created_at);
create index if not exists purchase_orders_supplier_idx on purchase_orders (supplier_id);

-- Notifikasi perangkat (bukan chat).
create table if not exists push_subscriptions (
  id serial primary key,
  role text not null default 'customer',
  wa text,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_role_idx on push_subscriptions (role);

-- Kotak masuk per pesanan (bukan chat antar-orang).
create table if not exists order_messages (
  id serial primary key,
  order_code text not null,
  studio boolean not null default false,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists order_messages_order_created_idx on order_messages (order_code, created_at);
create index if not exists order_messages_studio_unread_idx on order_messages (order_code, read_at) where studio;
create index if not exists order_messages_customer_unread_idx on order_messages (order_code, read_at) where not studio;

create table if not exists order_proofs (
  id serial primary key,
  order_code text not null,
  version int not null default 1,
  status text not null default 'menunggu',
  link text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists order_proofs_order_version_idx on order_proofs (order_code, version);
create index if not exists order_proofs_status_idx on order_proofs (status);
