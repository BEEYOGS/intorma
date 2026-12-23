/**
 * Penjaga penyamaran nomor di tampilan audit admin.
 *
 * Penyamaran saat menulis (`addAudit`) hanya berlaku untuk entri baru; entri
 * lama di database masih bisa memuat nomor mentah. Karena itu tampilan audit
 * di pengaturan dan beranda Owner juga harus menyamarkan sebelum dirender.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('daftar audit di pengaturan menyamarkan detail sebelum ditampilkan', () => {
  const page = baca('src/pages/admin/AdminSettingsPage.tsx');
  assert.match(page, /import \{ maskPhonesInText \} from '\.\.\/\.\.\/lib\/phone-mask'/);
  assert.match(page, /maskPhonesInText\(entry\.detail\)/);
  assert.doesNotMatch(page, /\{entry\.detail\}/, 'detail mentah tidak boleh dirender langsung');
});

test('aktivitas terakhir di beranda Owner menyamarkan detail', () => {
  const page = baca('src/pages/admin/AdminOwnerPage.tsx');
  assert.match(page, /import \{ maskPhonesInText \} from '\.\.\/\.\.\/lib\/phone-mask'/);
  assert.match(page, /maskPhonesInText\(entry\.detail\)/);
  assert.doesNotMatch(page, /\{entry\.detail\}/, 'detail mentah tidak boleh dirender langsung');
});
