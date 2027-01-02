/**
 * Penjaga regresi Studio Console ronde 3:
 * Mengunci agar halaman pelanggan yang sudah dimigrasikan ke obsidian-geist-nyx v2
 * (Reviews, Download, FAQ, PublicApproval, PublicTrackToken) serta tombol tersisa
 * di ChatWorkspace & MidtransCheckoutPanel tidak kembali memakai kelas `btn btn-*`
 * atau token CSS v1.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const MIGRATED_PAGES = [
  'src/pages/customer/ReviewsPage.tsx',
  'src/pages/customer/DownloadPage.tsx',
  'src/pages/customer/FaqPage.tsx',
  'src/pages/customer/PublicApprovalPage.tsx',
  'src/pages/customer/PublicTrackTokenPage.tsx',
];

const NO_LEGACY_BTN_FILES = [
  ...MIGRATED_PAGES,
  'src/components/chat/ChatWorkspace.tsx',
  'src/components/payment/MidtransCheckoutPanel.tsx',
];

const LEGACY_BTN_RE = /(?<!oc-)\bbtn-(?:primary|secondary|outline|ghost|danger|sm|lg)\b/;
const LEGACY_VAR_RE =
  /var\(--(?:bg|bg-subtle|border|border-strong|surface-hover|text-primary|text-secondary|text-muted|accent|success|warning|success-fg|warning-fg)\)/;

test('ronde 3: tidak ada kelas tombol legacy btn-* di halaman pelanggan dan komponen inti', () => {
  const hits: string[] = [];
  for (const rel of NO_LEGACY_BTN_FILES) {
    const lines = read(rel).split('\n');
    for (const [idx, line] of lines.entries()) {
      if (LEGACY_BTN_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    }
  }
  assert.deepEqual(hits, [], `kelas btn-* legacy ditemukan:\n${hits.join('\n')}`);
});

test('ronde 3: halaman pelanggan termigrasi memakai token v2 tanpa token CSS v1', () => {
  const hits: string[] = [];
  for (const rel of MIGRATED_PAGES) {
    const lines = read(rel).split('\n');
    for (const [idx, line] of lines.entries()) {
      if (LEGACY_VAR_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    }
  }
  assert.deepEqual(hits, [], `token CSS v1 ditemukan:\n${hits.join('\n')}`);
});

test('ronde 3: kontrol interaktif utama dan aksesibilitas tetap terjaga', () => {
  const reviews = read('src/pages/customer/ReviewsPage.tsx');
  assert.match(reviews, /aria-pressed=\{rating === value\}/);
  assert.match(reviews, /aria-label="Filter rating ulasan"/);

  const download = read('src/pages/customer/DownloadPage.tsx');
  assert.match(download, /role="tablist"/);
  assert.match(download, /role="tabpanel"/);
  assert.match(download, /oc-btn oc-btn-primary/);

  const faq = read('src/pages/customer/FaqPage.tsx');
  assert.match(faq, /aria-expanded=\{isOpen\}/);
  assert.match(faq, /oc-input h-10 pl-9 pr-4/);

  const approval = read('src/pages/customer/PublicApprovalPage.tsx');
  assert.match(approval, /--v2-success-border/);
  assert.match(approval, /--v2-warning-border/);

  const trackToken = read('src/pages/customer/PublicTrackTokenPage.tsx');
  assert.match(trackToken, /--v2-info-border/);
  assert.match(trackToken, /--v2-danger-border/);
});
