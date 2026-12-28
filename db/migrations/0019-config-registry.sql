-- 0019 - Foundation Owner-Configurable Control Center & Master UMK (Blueprint v4, aditif)
--
-- Menambah tabel configuration registry berversi, change requests, approvals,
-- publish events, config audit logs (append-only), serta master wage_minimum_rules
-- (Addendum v3 Bab 32). Tidak mengubah atau menghapus tabel yang sudah ada.
-- Semua pernyataan aditif dan idempoten.

BEGIN;

create table if not exists config_definitions (
  key text primary key,
  domain text not null,
  value_type text not null check (
    value_type in ('string', 'integer', 'decimal', 'boolean', 'enum', 'time', 'json', 'string_list')
  ),
  default_json jsonb not null default 'null'::jsonb,
  validation_json jsonb not null default '{}'::jsonb,
  allowed_scopes jsonb not null default '["global","company"]'::jsonb,
  risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
  requires_approval boolean not null default false,
  locked_guardrail boolean not null default false,
  sensitive boolean not null default false,
  editable_without_deploy boolean not null default true,
  description text not null default '',
  help_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists config_definitions_domain_idx
  on config_definitions (domain);

create table if not exists config_versions (
  id text primary key,
  config_key text not null references config_definitions(key),
  company_id text not null default 'default',
  location_id text not null default '',
  scope_type text not null default 'company' check (
    scope_type in ('global', 'company', 'location', 'department', 'grade')
  ),
  scope_id text not null default 'default',
  value_json jsonb not null,
  version_number integer not null check (version_number >= 1),
  status text not null default 'draft' check (
    status in ('draft', 'published', 'superseded', 'rolled_back')
  ),
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  reason text not null default '',
  source_document text not null default '',
  diff_json jsonb not null default '{}'::jsonb,
  impact_summary_json jsonb not null default '{}'::jsonb,
  rolled_back_from_id text,
  created_by text not null,
  approved_by text,
  published_by text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  published_at timestamptz,
  constraint config_versions_effective_window_check
    check (effective_until is null or effective_until > effective_from)
);

create unique index if not exists config_versions_scope_number_key
  on config_versions (config_key, company_id, location_id, scope_type, scope_id, version_number);

create index if not exists config_versions_lookup_idx
  on config_versions (company_id, config_key, status, effective_from desc);

create table if not exists config_change_requests (
  id text primary key,
  version_id text not null references config_versions(id),
  config_key text not null references config_definitions(key),
  status text not null default 'draft' check (
    status in ('draft', 'pending_approval', 'approved', 'rejected', 'published', 'cancelled')
  ),
  reason text not null default '',
  diff_json jsonb not null default '{}'::jsonb,
  impact_summary_json jsonb not null default '{}'::jsonb,
  requested_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists config_change_requests_status_idx
  on config_change_requests (status, created_at desc);

create table if not exists config_approvals (
  id text primary key,
  change_request_id text not null references config_change_requests(id),
  approver text not null,
  decision text not null check (decision in ('approved', 'rejected')),
  comment text not null default '',
  auth_context text not null default 'session',
  created_at timestamptz not null default now()
);

create index if not exists config_approvals_request_idx
  on config_approvals (change_request_id, created_at desc);

create table if not exists config_publish_events (
  id text primary key,
  version_id text not null references config_versions(id),
  config_key text not null references config_definitions(key),
  event_type text not null check (event_type in ('published', 'rollback', 'superseded')),
  actor text not null,
  environment text not null default 'development',
  outcome text not null default 'ok',
  created_at timestamptz not null default now()
);

create index if not exists config_publish_events_key_idx
  on config_publish_events (config_key, created_at desc);

create table if not exists config_audit_logs (
  id bigserial primary key,
  config_key text not null,
  version_id text,
  action text not null,
  actor text not null,
  before_hash text not null default '',
  after_hash text not null default '',
  diff_json jsonb not null default '{}'::jsonb,
  reason text not null default '',
  correlation_id text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists config_audit_logs_key_created_idx
  on config_audit_logs (config_key, created_at desc);

create table if not exists wage_minimum_rules (
  id text primary key,
  country_code text not null default 'ID',
  province_code text not null,
  province_name text not null,
  regency_code text not null,
  regency_name text not null,
  minimum_type text not null check (minimum_type in ('UMP', 'UMK', 'UMSP', 'UMSK')),
  sector_code text not null default '',
  amount bigint not null check (amount >= 0),
  valid_from date not null,
  valid_to date,
  decree_number text not null default '',
  source_document_url text not null default '',
  verification_status text not null default 'draft' check (
    verification_status in ('draft', 'verified', 'superseded')
  ),
  verified_by text,
  verified_at timestamptz,
  created_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wage_minimum_rules_window_check
    check (valid_to is null or valid_to >= valid_from),
  constraint wage_minimum_rules_verified_source_check
    check (
      verification_status <> 'verified'
      or (length(btrim(decree_number)) > 0 and length(btrim(source_document_url)) > 0)
    )
);

create index if not exists wage_minimum_rules_lookup_idx
  on wage_minimum_rules (regency_code, minimum_type, verification_status, valid_from desc);

COMMIT;
