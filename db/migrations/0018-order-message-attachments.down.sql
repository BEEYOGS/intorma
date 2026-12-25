-- 0018 rollback - Lepas kolom lampiran dari order_messages.
-- Kolom hasil konvergensi skema (sender/read_by_*) dibiarkan: aditif, sudah
-- dipakai kode, dan tidak mengganggu pemasangan versi sebelumnya.

BEGIN;

alter table order_messages drop column if exists attachment_code;
alter table order_messages drop column if exists attachment_name;
alter table order_messages drop column if exists attachment_mime;
alter table order_messages drop column if exists attachment_size;

COMMIT;
