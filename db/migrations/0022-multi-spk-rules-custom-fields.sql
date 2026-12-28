-- 0022 - Multi-Item Order, Multi-SPK (work_orders), Custom Fields Builder,
-- Business Rules (allowlist), dan Workflow Definitions (Blueprint v4, aditif).

BEGIN;

create table if not exists order_items (
  id text primary key,
  order_code text not null,
  product_name text not null,
  category text not null default 'print',
  width_mm integer check (width_mm is null or width_mm > 0),
  height_mm integer check (height_mm is null or height_mm > 0),
  qty integer not null default 1 check (qty >= 1),
  material text not null default '',
  finishing text not null default '',
  unit_price bigint not null default 0 check (unit_price >= 0),
  line_total bigint not null default 0 check (line_total >= 0),
  snapshot_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists order_items_order_idx on order_items (order_code);

create table if not exists work_orders (
  id text primary key,
  spk_number text unique not null,
  order_code text not null,
  order_item_id text references order_items(id),
  machine_code text not null default '',
  assigned_operator text not null default '',
  route_steps_json jsonb not null default '["prepress","print","finishing","qc"]'::jsonb,
  status text not null default 'not_released' check (
    status in (
      'not_released', 'ready_to_schedule', 'scheduled', 'printing',
      'finishing', 'qc_pending', 'rework', 'qc_passed', 'ready_for_handover', 'delivered'
    )
  ),
  proof_version_ref text not null default '',
  notes text not null default '',
  due_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists work_orders_order_idx on work_orders (order_code);
create index if not exists work_orders_status_idx on work_orders (status);

create table if not exists custom_field_definitions (
  id text primary key,
  entity text not null check (entity in ('order', 'customer', 'product', 'employee')),
  field_key text not null,
  label text not null,
  field_type text not null check (
    field_type in ('text', 'long_text', 'number', 'decimal', 'currency', 'date', 'boolean', 'select', 'multi_select')
  ),
  required boolean not null default false,
  options_json jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_by text not null,
  created_at timestamptz not null default now(),
  unique (entity, field_key)
);

create table if not exists custom_field_values (
  id text primary key,
  field_def_id text not null references custom_field_definitions(id),
  entity text not null,
  entity_id text not null,
  value_json jsonb not null,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  unique (field_def_id, entity_id)
);

create table if not exists business_rules (
  id text primary key,
  name text not null,
  domain text not null check (
    domain in ('pricing', 'order', 'billing', 'inventory', 'attendance', 'payroll', 'qc', 'notification')
  ),
  trigger text not null,
  priority integer not null default 10,
  enabled boolean not null default true,
  conditions_json jsonb not null,
  actions_json jsonb not null,
  cooldown_minutes integer not null default 0 check (cooldown_minutes >= 0 and cooldown_minutes <= 43200),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workflow_definitions (
  id text primary key,
  domain text not null,
  name text not null,
  active_version integer not null default 1,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists workflow_versions (
  id text primary key,
  workflow_id text not null references workflow_definitions(id),
  version_number integer not null check (version_number >= 1),
  steps_json jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  created_by text not null,
  created_at timestamptz not null default now(),
  unique (workflow_id, version_number)
);

COMMIT;
