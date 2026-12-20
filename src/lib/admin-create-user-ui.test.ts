import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..', '..');

test('API client exposes adminCreateUser ke POST /api/admin/users', () => {
  const src = fs.readFileSync(path.join(root, 'src', 'lib', 'api.ts'), 'utf8');
  assert.match(src, /adminCreateUser/);
  assert.match(src, /\/api\/admin\/users/);
  assert.match(src, /method:\s*'POST'/);
});

test('halaman pengaturan admin punya form tambah akun divisi dan memanggil api.adminCreateUser', () => {
  const src = fs.readFileSync(path.join(root, 'src', 'pages', 'admin', 'AdminSettingsPage.tsx'), 'utf8');
  assert.match(src, /Tambah akun divisi/);
  assert.match(src, /api\.adminCreateUser\(/);
  assert.match(src, /Buat akun/);
  // field wajib: username + password + role (aria-label / placeholder)
  assert.match(src, /aria-label="Username"/);
  assert.match(src, /aria-label="Password akun baru"/);
  assert.match(src, /aria-label="Role akun"/);
});
