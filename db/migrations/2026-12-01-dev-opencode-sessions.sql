create table if not exists dev_opencode_sessions (
  id uuid primary key default gen_random_uuid(),
  opencode_session_id text not null unique,
  title varchar(120) not null,
  target_scope text not null check (
    target_scope in ('FRONTEND', 'API_BACKEND', 'NEON_DB', 'FONNTE', 'GDRIVE', 'VERCEL_DEPLOY')
  ),
  status text not null default 'ACTIVE' check (
    status in ('ACTIVE', 'COMMITTED', 'DEPLOYED', 'ARCHIVED')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dev_opencode_sessions_updated_idx
  on dev_opencode_sessions(updated_at desc);
