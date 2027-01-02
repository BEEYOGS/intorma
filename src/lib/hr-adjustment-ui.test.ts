/**
 * Penjaga UI HR: pengajuan koreksi absensi yang masih `pending` harus punya
 * tombol Setujui/Tolak yang memanggil endpoint keputusan, dan tombolnya 44px.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/AdminHrPage.tsx'), 'utf8').replace(/\r\n/g, '\n');

test('AdminHrPage menampilkan aksi Setujui/Tolak untuk koreksi absensi pending', () => {
  assert.match(
    page,
    /adj\.status === 'pending' \? \(/,
    'tombol keputusan hanya muncul untuk koreksi berstatus pending',
  );
  const decisionCalls = page.match(
    /\/api\/admin\/ops\/hr\/attendance\/adjustments\/\$\{encodeURIComponent\(adj\.id\)\}/g,
  );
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
