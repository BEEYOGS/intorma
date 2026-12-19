import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = fs.readFileSync(
  path.join(root, 'src', 'pages', 'admin', 'AdminLoginPage.tsx'),
  'utf8',
);

test('halaman login admin menampilkan badge per divisi', () => {
  for (const role of ['OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC']) {
    assert.match(page, new RegExp(role), `role ${role} harus muncul`);
  }
  assert.match(page, /ROLE_LABELS\[role\]/);
  assert.match(page, /aria-label="Divisi yang dapat masuk"/);
});

test('setiap badge memakai ikon peran yang sama dengan sidebar', () => {
  assert.match(page, /Crown/);
  assert.match(page, /ShieldCheck/);
  assert.match(page, /PenTool/);
  assert.match(page, /Printer/);
  assert.match(page, /Boxes/);
});
