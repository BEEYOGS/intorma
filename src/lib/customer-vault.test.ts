import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = fs.readFileSync(
  path.join(root, 'src', 'pages', 'admin', 'AdminCustomersPage.tsx'),
  'utf8',
);

test('customer vault: pencarian didebounce dan dibatasi 20 hasil', () => {
  assert.match(page, /window\.setTimeout\(\(\) => setDebouncedQuery/);
  assert.match(page, /filtered\.slice\(0, 20\)/);
  assert.match(page, /Tampilkan semua/);
});

test('customer vault: peringatan duplikat nomor WA', () => {
  assert.match(page, /duplicates/);
  assert.match(page, /Peringatan:.*nomor WhatsApp terdeteksi duplikat/);
});

test('customer vault: order serupa (pesan lagi) dari riwayat pelanggan', () => {
  assert.match(page, /buildReorderHref/);
  assert.match(page, /reorderLinkFor/);
  assert.match(page, /Pesan Lagi/);
});