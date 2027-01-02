/**
 * Penjaga integrasi Jurnal Follow-Up Pelanggan di halaman admin Pelanggan.
 *
 * Logika murni ada di `customer-followup.test.ts`; berkas ini memastikan UI
 * benar-benar memakai modul itu, formulir hanya tampil bagi role berizin,
 * kontrol punya target sentuh 44px, dan hasil simpan dilaporkan jujur.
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

test('halaman pelanggan memakai modul follow-up dan API admin', () => {
  assert.match(page, /from '\.\.\/\.\.\/lib\/customer-followup'/);
  assert.match(page, /indexCustomerFollowUps\(savedFollowUps\)/);
  assert.match(page, /summarizeCustomerFollowUps\(savedFollowUps, intelNow\)/);
  assert.match(page, /parseCustomerFollowUpInput\(/);
  assert.match(page, /api\.adminCreateCustomerFollowUp\(/);
  assert.match(page, /data\?\.customerFollowUps \?\? \[\]/);
  assert.match(page, /data\?\.canFollowUpCustomers === true/);
  assert.match(page, /followUpOutcomeLabel\(entry\.outcome\)/);
  assert.match(page, /FOLLOW_UP_TONE_CLASS\[meta\?\.tone \?\? 'neutral'\]/);
});

test('drawer menampilkan jurnal follow-up dengan formulir berizin dan target sentuh 44px', () => {
  assert.match(page, /aria-labelledby="customer-followup-title"/);
  assert.match(page, /Jurnal Follow-Up/);
  assert.match(page, /Riwayat Kontak \(\{selectedFollowUps\.length\}\)/);
  assert.match(page, /htmlFor="customer-followup-outcome"/);
  assert.match(page, /id="customer-followup-outcome"/);
  assert.match(page, /htmlFor="customer-followup-note"/);
  assert.match(page, /id="customer-followup-note"/);
  assert.match(page, /htmlFor="customer-followup-next"/);
  assert.match(page, /id="customer-followup-next"/);
  assert.match(page, /maxLength=\{FOLLOW_UP_NOTE_MAX\}/);
  assert.match(page, /handleSubmitFollowUp/);
  assert.match(page, /disabled=\{followUpSaving\}/);

  const journal = page.slice(page.indexOf('customer-followup-title'));
  assert.match(
    journal,
    /min-h-11[^"]*rounded-md\b[^"]*bg-\[var\(--v2-bg-button-contrast\)\][^"]*text-\[var\(--v2-text-inverse\)\]/,
    'tombol simpan follow-up harus 44px, aksen v2, dan teks kontras',
  );
  assert.match(journal, /<select[\s\S]*?min-h-11/);
  assert.match(journal, /<textarea[\s\S]*?min-h-11/);
  assert.match(journal, /<DatePicker[\s\S]*?id="customer-followup-next"[\s\S]*?min=\{todayDateInput\}/);
  assert.match(journal, /role="alert"/);
  assert.match(journal, /role="status"/);
  assert.match(journal, /Catatan follow-up tersimpan\./);
  assert.match(journal, /Belum ada catatan follow-up untuk pelanggan ini\./);
  assert.match(page, /canManageFollowUps \? \(/);
  assert.match(page, /tidak memiliki izin mencatat/);
});

test('jurnal mengikuti pelanggan terpilih dan menandai jadwal yang lewat', () => {
  assert.match(page, /indexCustomerFollowUps\(savedFollowUps\)/);
  assert.match(page, /normalizeWA\(selectedCustomer\.wa\)/);
  assert.match(page, /selectedFollowUps/);
  assert.match(page, /Lewat jadwal/);
  assert.match(page, /Berikutnya/);
  assert.match(page, /followUpSummary\.overdue/);
  assert.match(page, /followUpSummary\.dueSoon/);
  assert.equal((page.match(/<h1/g) ?? []).length, 0, 'halaman admin tidak boleh menambah <h1> baru');
});
