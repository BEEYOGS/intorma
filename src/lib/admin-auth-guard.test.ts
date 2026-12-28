import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiHttpError, adminFetch, getAdminToken, isAdminAuthError, setAdminToken } from './api';

test('isAdminAuthError mendeteksi HTTP 401 dan pesan token kedaluwarsa server', () => {
  assert.equal(isAdminAuthError(new ApiHttpError('Gagal', 401)), true);
  assert.equal(isAdminAuthError(new Error('Token admin tidak valid atau kedaluwarsa.')), true);
  assert.equal(isAdminAuthError(new Error('Sesi berakhir')), true);
  assert.equal(isAdminAuthError(new ApiHttpError('Forbidden', 403)), false);
  assert.equal(isAdminAuthError(new ApiHttpError('Server error', 500)), false);
});

test('adminFetch tidak mengirim Bearer null dan memanggil onUnauthorized saat tanpa token', async () => {
  setAdminToken(null);
  let called = 0;
  const res = await adminFetch('/api/admin/config', undefined, () => {
    called += 1;
  });
  assert.equal(res.status, 401);
  assert.equal(called, 1);
  assert.equal(getAdminToken(), null);
});

test('index.html tidak lagi memuat Google Fonts eksternal karena Geist dibundel lokal', () => {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
  assert.equal(html.includes('fonts.googleapis.com'), false);
  assert.equal(html.includes('fonts.gstatic.com'), false);
});

test('App.tsx membatasi rute eksperimen /varian hanya di mode DEV', () => {
  const appSrc = readFileSync(join(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert.match(appSrc, /if\s*\(\s*import\.meta\.env\.DEV\s*\)\s*\{[\s\S]*\/varian/);
});
