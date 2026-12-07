-- Data dummy HANYA untuk database Postgres sementara di GitHub Actions.
-- Tidak dipakai untuk produksi dan tidak berisi kredensial nyata.
insert into admin_accounts (username, label, password_hash, active, role)
values ('ci-owner', 'CI Owner', 'ci-not-a-password', true, 'owner')
on conflict (username) do nothing;

insert into customers (name, wa, email, password_hash)
values ('CI Pelanggan', '081200000000', 'ci.pelanggan@example.invalid', 'ci-not-a-password')
on conflict (email) do nothing;

insert into orders (
  code, name, wa, service_label, brief, status, price, paid,
  customer_id, deadline, access_token
)
values (
  'INT-290526001', 'CI Pelanggan', '081200000000', 'Desain Logo',
  'Data dummy untuk audit aksesibilitas halaman terautentikasi.',
  'selesai', 350000, true,
  (select id from customers where email = 'ci.pelanggan@example.invalid'),
  current_date + 1, md5('ci-access-token')
)
on conflict (code) do nothing;
