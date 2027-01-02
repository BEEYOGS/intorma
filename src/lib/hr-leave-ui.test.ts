/**
 * Penjaga UI HR: pengajuan cuti pending harus punya tombol Setujui/Tolak 44px
 * ke endpoint keputusan, dan tab cuti harus menampilkan saldo + form saldo.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/AdminHrPage.tsx'), 'utf8').replace(/\r\n/g, '\n');

test('AdminHrPage menampilkan saldo cuti & aksi Setujui/Tolak cuti pending', () => {
  assert.match(page, /Saldo Cuti Tahunan/, 'ringkasan saldo cuti tahunan harus tampil');
  assert.match(page, /\/api\/admin\/ops\/hr\/leave\/balances/, 'harus ada form endpoint saldo cuti');
  assert.match(page, /lv\.status === 'pending' \? \(/, 'tombol keputusan hanya muncul untuk cuti pending');
  const decisionCalls = page.match(/\/api\/admin\/ops\/hr\/leave\/\$\{encodeURIComponent\(lv\.id\)\}/g);
  assert.ok((decisionCalls?.length ?? 0) >= 2, 'harus ada panggilan endpoint keputusan untuk approve dan reject');
  assert.match(page, /decision: 'APPROVED'/);
  assert.match(page, /decision: 'REJECTED'/);
  assert.match(
    page,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--v2-success-border\)\]/,
    'tombol Setujui minimal 44px',
  );
  assert.match(
    page,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--v2-danger-border\)\]/,
    'tombol Tolak minimal 44px',
  );
});
