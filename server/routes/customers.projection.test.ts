/**
 * Probe ulang temuan audit F-3 terhadap endpoint NYATA (bukan unit test).
 * Sebelum perbaikan: /api/customer/auth mengirim admin_note, qc, workflow, snapshot.
 * Setelah perbaikan: qc & workflow harus hilang; data yang dipakai UI tetap ada.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-f3-probe-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { createApiApp } = await import('../app');
const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('F-3: /api/customer/auth tidak lagi membocorkan data kerja internal', async () => {
  const response = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '081234567890' }),
  });
  assert.equal(response.status, 200);

  const body = (await response.json()) as { orders?: Array<Record<string, unknown>> };
  const orders = body.orders ?? [];
  assert.ok(orders.length > 0, 'prasyarat: ada pesanan contoh untuk nomor ini');

  const leaked: string[] = [];
  for (const order of orders) {
    for (const field of ['qc', 'workflow', 'production_tasks', 'internal_note']) {
      if (field in order) leaked.push(field);
    }
  }
  assert.deepEqual(leaked, [], `field internal bocor: ${[...new Set(leaked)].join(', ')}`);

  // UI pelanggan masih mendapat yang dibutuhkannya.
  const first = orders[0];
  assert.equal(typeof first.code, 'string');
  assert.ok('price' in first, 'harga harus tetap ada');
  assert.ok('admin_note' in first, 'Catatan Studio tetap ditampilkan');
});
