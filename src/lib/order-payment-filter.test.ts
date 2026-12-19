import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = fs.readFileSync(
  path.join(root, 'src', 'pages', 'admin', 'AdminOrdersPage.tsx'),
  'utf8',
);

test('daftar pesanan punya filter status pembayaran', () => {
  assert.match(page, /paymentStatusFilter/);
  assert.match(page, /aria-label="Filter status pembayaran"/);
  assert.match(page, /<option value="pending_review">Menunggu verifikasi<\/option>/);
});

test('filter pembayaran memisahkan lunas, belum bayar, menunggu verifikasi, ditolak', () => {
  assert.match(page, /const paymentBucket = o\.paid/);
  assert.match(page, /paymentBucket !== paymentStatusFilter/);
  assert.match(page, /'pending_review'/);
  assert.match(page, /'rejected'/);
});
