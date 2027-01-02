import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const nav = readFileSync(new URL('../components/layout/admin-nav.ts', import.meta.url), 'utf8');
const serverApp = readFileSync(new URL('../../server/app.ts', import.meta.url), 'utf8');
const route = readFileSync(new URL('../../server/routes/inbox.ts', import.meta.url), 'utf8');
const store = readFileSync(new URL('../../server/store.ts', import.meta.url), 'utf8');
const meta = readFileSync(new URL('./route-meta.ts', import.meta.url), 'utf8');

test('kotak masuk punya rute pelanggan dan admin', () => {
  assert.match(app, /path === '\/admin\/pesan'/);
  assert.match(app, /path === '\/pesan'/);
  assert.match(nav, /href: '\/admin\/pesan'/);
  assert.match(serverApp, /mountInboxRoutes\(app\)/);
});

test('rute kotak masuk tidak pernah menerima identitas dari body', () => {
  assert.ok(!/req\.body/.test(route), 'identitas harus dari header/token, bukan body');
  assert.match(route, /verifyAdminHeader\(req\)/);
  assert.match(route, /x-customer-wa/);
});

test('kepemilikan pelanggan ditegakkan di dalam query, bukan di pemanggil', () => {
  assert.match(store, /o\.wa = \$2/);
  assert.match(store, /where \(\$1 = 'studio' or o\.wa = \$2\)/);
});

test('halaman pesan tidak diindeks mesin pencari', () => {
  assert.match(meta, /'\/pesan':/);
  assert.match(meta, /'\/admin\/pesan':/);
  const pesanBlock = meta.slice(meta.indexOf("'/pesan':"));
  assert.match(pesanBlock.slice(0, 200), /noindex: true/);
});

test('InboxButtons menolak count undefined/NaN dan AdminShell tidak menggandakan tombol Cari saat sidebar terbuka', () => {
  const inboxButtons = readFileSync(new URL('../components/layout/InboxButtons.tsx', import.meta.url), 'utf8');
  const adminShell = readFileSync(new URL('../components/layout/AdminShell.tsx', import.meta.url), 'utf8');
  assert.match(inboxButtons, /if \(!Number\.isFinite\(count\) \|\| count <= 0\) return null;/);
  assert.match(inboxButtons, /Number\.isFinite\(notifications\?\.total\)/);
  assert.match(adminShell, /sidebarCollapsed \? 'sm:inline-flex' : 'sm:inline-flex lg:hidden'/);
});
