/**
 * Smoke test untuk bundle produksi `api/index.js` — persis yang dilayani Vercel.
 * Membuktikan bundle hasil build benar-benar bisa melayani permintaan dan
 * memuat perbaikan Fase 1, sebelum di-push ke produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-bundle-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
process.env.ADMIN_PASSWORD = 'bundle-smoke-password';

// Bundle adalah artefak ESM tanpa ekstensi .mjs; impor lewat path file.
const bundleUrl = new URL('../api/index.js', import.meta.url).href;
const { default: app } = (await import(bundleUrl)) as { default: import('express').Express };

const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('bundle produksi melayani permintaan', async () => {
  // Rute publik tanpa otentikasi: status integrasi admin hanya membaca env.
  const response = await fetch(`${baseUrl}/api/admin/auth-status`);
  assert.equal(response.status, 200, 'rute publik harus hidup di bundle');
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(typeof body, 'object', 'respons harus berupa JSON object');
});

test('bundle memuat perbaikan F-3: portal tidak mengirim qc/workflow', async () => {
  const response = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '081234567890' }),
  });
  assert.equal(response.status, 200);
  const body = (await response.json()) as { orders?: Array<Record<string, unknown>> };
  const orders = body.orders ?? [];
  assert.ok(orders.length > 0, 'prasyarat: ada pesanan contoh');
  const leaked: string[] = [];
  for (const order of orders) {
    for (const field of ['qc', 'workflow', 'production_tasks']) {
      if (field in order) leaked.push(field);
    }
  }
  assert.deepEqual(leaked, [], `bundle masih membocorkan: ${[...new Set(leaked)].join(', ')}`);
});

test('bundle memuat perbaikan F-2: penjaga penyimpanan ada', async () => {
  const source = await import('node:fs').then((fs) => fs.readFileSync(new URL(bundleUrl), 'utf8'));
  assert.ok(
    source.includes('assertDatabaseConfiguredOutsideProduction') ||
      source.includes('INTORMA_ALLOW_EPHEMERAL_STORE'),
    'penjaga penyimpanan produksi harus ikut ter-bundle',
  );
});
