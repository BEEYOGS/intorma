-- 0015 - Gerbang ACC Desain bertoken, kuota revisi, dan folder kerja SPK (additive)
--
-- Menambah kolom opsional pada order_proofs (approval_token, revision_quota,
-- locked_file_url) serta pada orders (designer_code, drive_folder_name) tanpa
-- mengubah atau menghapus data yang sudah ada.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'order_proofs'
  ) then
    alter table order_proofs add column if not exists approval_token text;
    alter table order_proofs add column if not exists revision_quota integer not null default 3;
    alter table order_proofs add column if not exists locked_file_url text;
    create unique index if not exists order_proofs_approval_token_key
      on order_proofs (approval_token) where approval_token is not null;
    update order_proofs
       set approval_token = md5(gen_random_uuid()::text || gen_random_uuid()::text || id || order_code)
     where approval_token is null or btrim(approval_token) = '';
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) then
    alter table orders add column if not exists designer_code text not null default '';
    alter table orders add column if not exists drive_folder_name text not null default '';
  end if;
end $$;

COMMIT;
