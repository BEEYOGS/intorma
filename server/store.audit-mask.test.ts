/**
 * Audit tidak boleh menyimpan nomor telepon pelanggan mentah.
 *
 * `addAudit` adalah satu-satunya penulis audit di server; penyamaran di sana
 * berlaku untuk jalur lokal maupun Postgres. Kode pesanan (INT-...) harus
 * tetap utuh karena dipakai untuk menelusuri riwayat.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-audit-mask-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';

const { storeRepo } = await import('./store');

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

test('addAudit menyamarkan nomor telepon tetapi mempertahankan kode pesanan', async () => {
  await storeRepo.addAudit(
    'admin',
    'ORDER_NOTE',
    'INT-231226001',
    'Hubungi pelanggan 0812-3456-7890 soal revisi; kode INT-0812260012 menunggu.',
  );
  const [entry] = await storeRepo.getAudits(5);
  assert.ok(entry, 'audit harus tersimpan');
  assert.ok(!entry.detail.includes('0812-3456-7890'), 'nomor telepon mentah tidak boleh tersimpan');
  assert.ok(!entry.detail.includes('081234567890'), 'nomor tanpa pemisah juga tidak boleh');
  assert.match(entry.detail, /\*\*\*7890/);
  assert.match(entry.detail, /INT-0812260012/, 'kode pesanan tidak boleh ikut tersamar');
  assert.equal(entry.target, 'INT-231226001');
});

test('addAudit tanpa nomor tidak mengubah detail', async () => {
  await storeRepo.addAudit('admin', 'ORDER_STATUS', 'INT-231226002', 'Status diubah ke dikerjakan oleh admin.');
  const [entry] = await storeRepo.getAudits(1);
  assert.equal(entry.detail, 'Status diubah ke dikerjakan oleh admin.');
});
