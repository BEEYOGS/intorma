-- 0015 rollback - Lepas kolom Gerbang ACC & folder kerja SPK.
-- Hanya jalankan bila tidak lagi memakai fitur /acc/:token dan folder kerja SPK.

BEGIN;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'order_proofs'
  ) then
    drop index if exists order_proofs_approval_token_key;
    alter table order_proofs drop column if exists approval_token;
    alter table order_proofs drop column if exists revision_quota;
    alter table order_proofs drop column if exists locked_file_url;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) then
    alter table orders drop column if exists designer_code;
    alter table orders drop column if exists drive_folder_name;
  end if;
end $$;

COMMIT;
