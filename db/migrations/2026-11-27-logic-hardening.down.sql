-- Cabut pengaman bersama. Status pembayaran yang dinormalisasi migrasi naik
-- tidak dikembalikan secara otomatis; gunakan backup bila diperlukan.
drop trigger if exists admin_accounts_last_guard on admin_accounts;
drop function if exists guard_last_admin_account();
drop index if exists payments_one_pending_midtrans;
drop index if exists orders_client_request_id_key;
alter table orders drop column if exists client_request_id;
drop table if exists auth_rate_limits;
