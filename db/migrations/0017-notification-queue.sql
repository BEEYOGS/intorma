-- 0017 - Antrean notifikasi WhatsApp (notification_queue) dengan retry & logging error.
-- Kegagalan gateway WA (Fonnte/OpenWA) tidak boleh menggagalkan penyimpanan order.
-- Semua pernyataan bersifat aditif dan idempoten.

BEGIN;

create table if not exists notification_queue (
  id text primary key,
  channel text not null default 'WHATSAPP' check (channel in ('WHATSAPP')),
  target_phone text not null,
  template_key text not null,
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'PENDING' check (status in ('PENDING', 'SENT', 'FAILED')),
  retry_count integer not null default 0 check (retry_count >= 0),
  last_error text,
  next_retry_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notification_queue_pending_idx
  on notification_queue (status, next_retry_at)
  where status = 'PENDING';

COMMIT;
