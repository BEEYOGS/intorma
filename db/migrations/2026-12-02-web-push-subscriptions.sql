create table if not exists web_push_subscriptions (
  id bigserial primary key,
  admin_id integer references admin_accounts(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists web_push_subscriptions_admin_idx
  on web_push_subscriptions(admin_id);
