/**
 * Uji perilaku F-2: penyimpanan JSON harus menolak produksi tanpa DATABASE_URL,
 * dan tetap boleh dipakai di luar produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-f2-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { storeRepo } = await import('./store');

test.after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

test('F-2: produksi tanpa DATABASE_URL gagal keras, bukan diam-diam ke /tmp', async () => {
  const previous = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
  delete process.env.INTORMA_ALLOW_EPHEMERAL_STORE;
  try {
    await assert.rejects(
      () => storeRepo.getOrders(),
      /DATABASE_URL wajib diisi di produksi/,
      'produksi tanpa DB harus menolak, bukan menulis ke penyimpanan sementara',
    );
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = previous;
  }
});

test('F-2: di luar produksi penyimpanan JSON tetap jalan', async () => {
  (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
  const orders = await storeRepo.getOrders();
  assert.ok(Array.isArray(orders), 'pengembangan tetap memakai store JSON');
});

test('F-2: opt-in eksplisit tetap menghormati penyimpanan sementara', async () => {
  const previous = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
  process.env.INTORMA_ALLOW_EPHEMERAL_STORE = '1';
  try {
    const orders = await storeRepo.getOrders();
    assert.ok(Array.isArray(orders), 'INTORMA_ALLOW_EPHEMERAL_STORE=1 membuka jalan secara sadar');
  } finally {
    delete process.env.INTORMA_ALLOW_EPHEMERAL_STORE;
    (process.env as Record<string, string | undefined>).NODE_ENV = previous;
  }
});


