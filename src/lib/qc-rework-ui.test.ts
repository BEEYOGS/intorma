/**
 * Penjaga wiring tugas rework QC di UI dan server.
 *
 * Modul murni `rework.ts` + `qc.ts` hanya berguna bila panel QC benar-benar
 * menampilkan tugas yang bisa ditelusuri dan server meneruskan kode pesanan
 * ke sanitizer (sehingga tugas lahir dengan kode SPK/order yang benar).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('QcPanel menampilkan tugas rework beserta status dan riwayatnya', () => {
  const panel = baca('src/components/ui/QcPanel.tsx');
  assert.match(panel, /reworkTerbuka\(/);
  assert.match(panel, /REWORK_STATUS_LABEL/);
  assert.match(panel, /Tugas rework/);
  assert.match(panel, /savedQc\.rework_tasks/);
  assert.match(panel, /tugas\.riwayat\.length/);
  assert.match(panel, /tugas\.alasan/);
  assert.match(panel, /reworkAktif/);
});

test('panel QC di drawer punya key unik terpisah dari panel proof saudaranya', () => {
  const page = baca('src/pages/admin/AdminOrdersPage.tsx');
  const proofKeys = [...page.matchAll(/<OrderProofPanel[\s\S]*?key=\{([^}]+)\}/g)].map((m) => m[1].trim());
  const qcKeys = [...page.matchAll(/<QcPanel[\s\S]*?key=\{([^}]+)\}/g)].map((m) => m[1].trim());
  assert.equal(proofKeys.length, 1, 'harus ada satu OrderProofPanel ber-key');
  assert.equal(qcKeys.length, 1, 'harus ada satu QcPanel ber-key');
  assert.notEqual(
    qcKeys[0],
    proofKeys[0],
    'QcPanel dan OrderProofPanel bersaudara tidak boleh memakai key yang sama (React melempar peringatan duplicate key)',
  );
});

test('server meneruskan kode pesanan ke sanitizer tugas rework di kedua endpoint', () => {
  const admin = baca('server/routes/admin.ts');
  assert.match(
    admin,
    /sanitizeQcPatch\(body\.qc, currentQc, Date\.now\(\), code\)/,
    'PATCH /api/admin/orders/:code harus memberi kode pesanan ke tugas rework',
  );
  assert.match(
    admin,
    /sanitizeQcPatch\(req\.body\?\.qc \?\? req\.body \?\? \{\}, currentQc, Date\.now\(\), code\)/,
    'PATCH /api/admin/orders/:code/qc harus memberi kode pesanan ke tugas rework',
  );
});
