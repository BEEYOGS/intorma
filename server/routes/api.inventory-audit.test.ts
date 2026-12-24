/**
 * Uji integrasi HTTP pemeriksaan konsistensi catatan stok.
 *
 * Membuktikan wiring nyata: `GET /api/admin/inventory` mengembalikan laporan
 * audit dari `stok-audit.ts`, laporan bersih untuk mutasi yang ditulis lewat
 * API, dan laporan berisi temuan ketika berkas store sengaja dirusak (baris
 * mutasi dengan saldo sesudah yang salah). Store diarahkan ke direktori
 * sementara supaya data dev tidak tersentuh.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-inventory-audit-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'qc-integration-password';
process.env.ADMIN_SECRET = 'qc-integration-secret-0123456789abcdef';

const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

interface Laporan {
  total: number;
  konsisten: number;
  ok: boolean;
  temuan: Array<{ movement: { id: string; item_name: string }; errors: string[]; ringkasan: string }>;
}

interface Mutasi {
  id: string;
  type: 'in' | 'out';
  quantity: number;
  previous_quantity: number;
  new_quantity: number;
}

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : null };
}

async function login() {
  const result = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: process.env.ADMIN_PASSWORD }),
  });
  assert.equal(result.status, 200);
  const token = String((result.body as { token?: string }).token ?? '');
  assert.ok(token);
  return { authorization: `Bearer ${token}` };
}

test('laporan audit bersih untuk mutasi yang ditulis lewat API, lalu mendeteksi baris store yang dirusak', async () => {
  const headers = await login();

  const created = await call('/api/admin/inventory/items', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Kertas Uji Audit', category: 'paper', unit: 'lembar', minimum_quantity: 2 }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const itemId = String((created.body as { item: { id: string } }).item.id);

  const masuk = await call(`/api/admin/inventory/items/${itemId}/movements`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'in', quantity: 10, note: 'Uji masuk' }),
  });
  assert.equal(masuk.status, 201);
  const keluar = await call(`/api/admin/inventory/items/${itemId}/movements`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'out', quantity: 3, note: 'Uji keluar' }),
  });
  assert.equal(keluar.status, 201);
  const keluarMutasi = (keluar.body as { movement: Mutasi }).movement;
  assert.equal(keluarMutasi.previous_quantity, 10);
  assert.equal(keluarMutasi.new_quantity, 7);

  const bersih = await call('/api/admin/inventory', { headers });
  assert.equal(bersih.status, 200);
  const { movements, audit } = bersih.body as { movements: Mutasi[]; audit: Laporan };
  assert.equal(audit.ok, true);
  assert.equal(audit.total, movements.length);
  assert.equal(audit.konsisten, movements.length);
  assert.deepEqual(audit.temuan, []);

  // Rusak satu baris mutasi langsung di store JSON: saldo sesudah tidak cocok.
  const storePath = join(dataDir, 'intorma-store.json');
  const store = JSON.parse(await readFile(storePath, 'utf8')) as {
    inventoryMovements: Mutasi[];
  };
  assert.ok(store.inventoryMovements.length >= 2);
  const target = store.inventoryMovements.find((movement) => movement.id === keluarMutasi.id);
  assert.ok(target, 'mutasi keluar harus ada di store');
  target.new_quantity = 6; // seharusnya 7
  await writeFile(storePath, JSON.stringify(store, null, 2));

  const rusak = await call('/api/admin/inventory', { headers });
  assert.equal(rusak.status, 200);
  const laporan = (rusak.body as { audit: Laporan }).audit;
  assert.equal(laporan.ok, false);
  assert.equal(laporan.temuan.length, 1);
  assert.equal(laporan.temuan[0].movement.id, keluarMutasi.id);
  assert.equal(laporan.temuan[0].movement.item_name, 'Kertas Uji Audit');
  assert.match(laporan.temuan[0].ringkasan, /OUT Kertas Uji Audit/);
  assert.ok(laporan.temuan[0].errors.length > 0);
});
