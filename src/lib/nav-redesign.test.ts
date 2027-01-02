/**
 * Penjaga redesain navigasi gaya sidebar YouTube + perbaikan overflow /admin.
 *
 * Semua perilaku baru di-pin dari sumber (pola yang sama dengan penjaga UI
 * lain di repo ini), sedangkan verifikasi render/overflow dilakukan di browser
 * dan dicatat di docs/INTORMA_IMPLEMENTATION_PROGRESS.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_NAV,
  ADMIN_NAV_GROUPS,
  ADMIN_NAV_GROUP_META,
  ADMIN_PRIMARY_NAV_KEYS,
} from '../components/layout/admin-nav';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const baca = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const shell = baca('src/components/layout/AdminShell.tsx');
const header = baca('src/components/layout/Header.tsx');
const ordersPage = baca('src/pages/admin/AdminOrdersPage.tsx');

test('setiap grup admin punya ikon & warna, dan pill utama mewakili 4 tab bawah', () => {
  assert.deepEqual([...ADMIN_PRIMARY_NAV_KEYS], ['orders', 'payments', 'inventory', 'messages']);
  for (const key of ADMIN_PRIMARY_NAV_KEYS) {
    const item = ADMIN_NAV.find((entry) => entry.key === key);
    assert.ok(item, `kunci nav utama '${key}' harus ada di ADMIN_NAV`);
    assert.equal(item.href.startsWith('/admin'), true);
  }
  assert.equal(new Set(ADMIN_PRIMARY_NAV_KEYS).size, ADMIN_PRIMARY_NAV_KEYS.length);

  for (const group of ADMIN_NAV_GROUPS) {
    const meta = ADMIN_NAV_GROUP_META[group];
    assert.ok(meta, `meta grup '${group}' hilang`);
    assert.ok(
      typeof meta.icon === 'function' || typeof meta.icon === 'object',
      `ikon grup '${group}' harus komponen`,
    );
    assert.ok(meta.icon !== null);
    assert.ok(meta.color.length > 0 && meta.soft.length > 0, `warna grup '${group}' kosong`);

    const children = ADMIN_NAV.filter(
      (item) =>
        item.group === group &&
        !(ADMIN_PRIMARY_NAV_KEYS as readonly string[]).includes(item.key),
    );
    assert.ok(children.length > 0, `grup '${group}' menjadi kosong setelah pill utama dipisah`);
  }
});

test('sidebar admin: grup bisa dilipat, anak menjorok dengan garis konektor, grup aktif auto-buka', () => {
  assert.match(shell, /useCollapsedGroups\(\s*ADMIN_NAV_STORAGE_KEY,\s*ADMIN_NAV_GROUPS,\s*activeGroup,?\s*\)/);
  assert.match(shell, /aria-expanded=\{expanded\}/);
  assert.match(shell, /aria-controls=\{panelId\}/);
  assert.match(shell, /hidden=\{!expanded\}/);
  assert.match(shell, /ADMIN_NAV_GROUP_META\[group\]/);
  assert.match(shell, /style=\{\{ backgroundColor: meta\.soft, color: meta\.color \}\}/);
  /* Garis konektor vertikal + penanda titik pada anak yang aktif. */
  assert.match(shell, /absolute bottom-1 left-0 top-1 w-px bg-\[var\(--v2-border-base\)\]/);
  assert.match(shell, /absolute -left-4 top-1\/2 size-2 -translate-x-1\/2 -translate-y-1\/2 rounded-full bg-\[var\(--v2-bg-accent\)\]/);
  /* Item utama aktif memakai surface obsidian v2 berlapis + hairline tegas (tanpa balok putih menyilaukan). */
  assert.match(shell, /border-\[var\(--v2-border-strong\)\] bg-\[var\(--v2-bg-layer-02\)\] font-semibold text-\[var\(--v2-text-base\)\]/);
  /* Avatar peran punya titik status biru (live dot). */
  assert.match(shell, /bg-\[var\(--v2-info-fg\)\]/);
  /* Chevron berputar mengikuti status buka/lipat. */
  assert.match(shell, /expanded \? 'rotate-180' : ''/);
});

test('drawer pelanggan: Beranda pill utama + dua grup lipat dengan konektor, semua tautan lama tetap ada', () => {
  const awal = header.indexOf('const MOBILE_SECTIONS = [');
  const akhir = header.indexOf('] as const;', awal);
  assert.ok(awal >= 0 && akhir > awal, 'MOBILE_SECTIONS tidak ditemukan');
  const blok = header.slice(awal, akhir);
  for (const href of ['/katalog', '/order', '/kalkulator', '/lacak', '/ulasan', '/faq']) {
    assert.ok(blok.includes(`href: '${href}'`), `tautan seluler lama '${href}' hilang dari MOBILE_SECTIONS`);
  }
  assert.ok((blok.match(/links:\s*\[/g) ?? []).length === 2, 'harus ada dua grup lipat');

  assert.match(header, /useCollapsedGroups\(CUSTOMER_NAV_STORAGE_KEY, MOBILE_SECTION_IDS, activeMobileSection\)/);
  assert.match(header, /aria-expanded=\{expanded\}/);
  assert.match(header, /aria-controls=\{panelId\}/);
  assert.match(header, /hidden=\{!expanded\}/);
  assert.match(header, /absolute bottom-2 left-0 top-2 w-px bg-\[var\(--v2-border-base\)\]/);
  assert.match(header, /bg-\[var\(--v2-text-base\)\] font-semibold text-\[var\(--v2-bg-base\)\]/);
  assert.match(header, /aria-current=\{location\.pathname === '\/' \? 'page' : undefined\}/);
  /* Grup yang memuat halaman aktif otomatis terbuka lewat activeMobileSection. */
  assert.match(header, /section\.links\.some\(\(link\) => isMobileLinkActive\(location\.pathname, link\.href\)\)/);
  /* Tautan bantuan WA berteks kecil wajib memakai varian area sentuh ketat. */
  const waIdx = header.indexOf('WhatsApp {formatWaDisplay(bootstrap.settings.waNumber)}');
  assert.ok(waIdx > 0, 'tautan bantuan WhatsApp hilang dari drawer');
  const waAnchor = header.lastIndexOf('<a', waIdx);
  assert.ok(waAnchor >= 0, 'anchor bantuan WhatsApp tidak ditemukan');
  assert.match(
    header.slice(waAnchor, waIdx),
    /className="link-underline link-underline-tight /,
    'tautan bantuan WA harus memakai link-underline-tight agar area sentuh >= 44px',
  );
});

test('toolbar filter /admin memakai grid yang membungkus, bukan satu baris flex tanpa wrap', () => {
  /*
   * Diukur di 1296x888 sebelum perbaikan: baris filter selebar 1342px
   * mendorong documentElement.scrollWidth menjadi 1626px (clientWidth 1296).
   */
  assert.match(
    ordersPage,
    /grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6/,
  );
  assert.doesNotMatch(
    ordersPage,
    /<div className="flex items-center gap-2">\s*<Input\s+value=\{dateQuery\}/,
    'delapan filter tidak boleh kembali dalam satu baris flex tanpa wrap',
  );
  for (const label of [
    'Filter layanan',
    'Filter desainer',
    'Filter sumber order',
    'Filter status file',
    'Filter prioritas',
    'Filter status pembayaran',
    'Pilih rentang tanggal cepat',
  ]) {
    const idx = ordersPage.indexOf(`aria-label="${label}"`);
    assert.ok(idx >= 0, `kontrol '${label}' hilang`);
    const potongan = ordersPage.slice(idx, idx + 420);
    assert.match(potongan, /className="h-9 w-full min-w-0 text-xs"/, `'${label}' harus menyusut di grid`);
  }
});
