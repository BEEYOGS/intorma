/**
 * Penjaga integrasi fitur Intelijen Pelanggan di halaman admin Pelanggan.
 *
 * Logika murni diuji di `customer-intel.test.ts`; berkas ini memastikan UI
 * benar-benar memakai mesin tersebut (bukan modul yatim), kontrol filter punya
 * target sentuh 44px, dan aksi follow-up memakai jalur salin yang melaporkan
 * kegagalan.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = fs
  .readFileSync(path.join(root, 'src', 'pages', 'admin', 'AdminCustomersPage.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

test('halaman pelanggan memasang mesin intelijen untuk daftar dan ringkasan', () => {
  assert.match(page, /from '\.\.\/\.\.\/lib\/customer-intel'/);
  assert.match(page, /buildCustomerIntel\(customer, intelNow\)/);
  assert.match(page, /summarizeCustomerIntel\(customers, intelNow\)/);
  assert.match(page, /compareCustomerIntelPriority\(ai, bi\)/);
  assert.match(page, /aria-labelledby="customer-intel-title"/);
  assert.match(page, /Intelijen Pelanggan/);
});

test('filter segmen dan urutan intelijen tersedia dengan target sentuh 44px', () => {
  for (const label of ['VIP', 'Repeat', 'Berisiko', 'Baru']) {
    assert.ok(page.includes(`label: '${label}'`), `filter segmen ${label} hilang`);
  }
  for (const mode of ['prioritas', 'belanja', 'terbaru']) {
    assert.ok(page.includes(`id: '${mode}'`), `mode urutan ${mode} hilang`);
  }
  assert.match(page, /aria-label="Filter segmen pelanggan"/);
  assert.match(page, /aria-label="Urutkan pelanggan"/);
  assert.ok(
    (page.match(/aria-pressed=\{active\}/g) ?? []).length >= 2,
    'tombol filter dan urutan harus mengumumkan status aria-pressed',
  );
  assert.match(
    page,
    /const filterChipClass = \(active: boolean\) =>\s*`inline-flex min-h-11[\s\S]*?rounded-md rounded-bl-none/,
    'chip filter wajib min-h-11 dan bentuk rounded-bl-none',
  );
  assert.match(page, /filtered\.slice\(0, 20\)/, 'batas 20 pelanggan pertama harus tetap ada');
  assert.match(page, /segmentFilter/);
  assert.match(page, /sortMode/);
});

test('drawer pelanggan menampilkan RFM, risiko churn, draf follow-up, dan salin yang jujur', () => {
  assert.match(page, /aria-labelledby="customer-intel-drawer-title"/);
  assert.match(page, /Skor RFM/);
  assert.match(page, /Risiko Churn/);
  assert.match(page, /role="progressbar"/);
  assert.match(page, /aria-valuenow=\{selectedIntel\.churn\.riskScore\}/);
  assert.match(page, /Draf Follow-Up WhatsApp/);
  assert.match(
    page,
    /href=\{waHref\(selectedCustomer\.wa, selectedIntel\.followUpMessage\)\}/,
    'tautan WhatsApp harus memakai draf follow-up hasil mesin intelijen',
  );
  assert.match(
    page,
    /handleCopyFollowUp\(selectedCustomer\.wa, selectedIntel\.followUpMessage\)/,
  );
  assert.match(page, /copyText\(message\)/);
  assert.match(page, /'Tersalin!'/);
  assert.match(page, /'Salin draf'/);
  assert.match(page, /role="status"/);
  assert.match(page, /role="alert"/);

  const aksiFollowUp = page.slice(page.indexOf('Draf Follow-Up WhatsApp'));
  assert.match(
    aksiFollowUp,
    /min-h-11[^"]*rounded-md rounded-bl-none[^"]*bg-\[image:var\(--gradient-brand\)\]/,
    'tombol kirim WhatsApp minimal 44px',
  );
  assert.match(
    aksiFollowUp,
    /min-h-11[^"]*rounded-md rounded-bl-none border/,
    'tombol salin draf minimal 44px',
  );

  assert.match(page, /SEGMENT_TONE_CLASS\[intel\.segment\.id\]/);
  assert.match(page, /PRIORITY_TONE_CLASS\[intel\.priority\]/);
  assert.match(page, /PRIORITY_TONE_CLASS\[selectedIntel\.priority\]/);
});

test('hasil filter kosong menawarkan reset pencarian dan segmen', () => {
  assert.match(page, /Reset pencarian & filter/);
  assert.match(page, /resetDiscoveryFilters/);
});
