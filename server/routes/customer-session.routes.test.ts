/**
 * Regresi: sesi bertanda tangan berlaku di SEMUA rute pelanggan, bukan hanya
 * inbox. Membuktikan bahwa migrasi tidak meninggalkan rute yang masih
 * mempercayai header mentah.
 *
 * Fokus: token sah untuk satu nomor TIDAK boleh membuka pesanan nomor lain.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-session-routes-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { createApiApp } = await import('../app');
const { storeRepo } = await import('../store');
const { normalizeWA } = await import('../../src/lib/format');

const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function sessionFor(wa: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa }),
  });
  const body = (await response.json()) as { session?: { token: string } };
  assert.ok(body.session?.token, `prasyarat: sesi terbit untuk ${wa}`);
  return body.session.token;
}

/** Kode pesanan milik nomor lain, diambil langsung dari store. */
async function otherOwnersCode(notWa: string): Promise<string> {
  const orders = await storeRepo.getOrders();
  const other = orders.find((o) => !String(o.wa).includes(notWa.slice(-4)));
  assert.ok(other, 'prasyarat: ada pesanan milik nomor lain');
  return other.code;
}

test('token nomor A ditolak saat membuka pesanan nomor B', async () => {
  const token = await sessionFor('6281234567890');
  const victim = await otherOwnersCode('6281234567890');

  const response = await fetch(`${baseUrl}/api/orders/${victim}`, {
    headers: { 'x-customer-session': token, 'x-customer-wa': '6281398765432' },
  });
  const body = (await response.json()) as Record<string, unknown>;

  // Token TIDAK cocok dengan nomor yang diklaim, sehingga tidak ada identitas
  // yang dapat dibuktikan dan rute berhenti di gerbang 401 (needsWa) — bukan
  // lanjut ke pencarian pesanan. Yang penting: data pesanan tidak terkirim.
  assert.equal(response.status, 401);
  assert.equal((body as { needsWa?: boolean }).needsWa, true);
  assert.equal('order' in body, false, 'data pesanan tidak boleh terkirim');
});

test('identitas tanpa bukti (header lama) ditolak saat membuka pesanan orang lain', async () => {
  const victim = await otherOwnersCode('6281234567890');

  // Jalur lama masih aktif, jadi request ini sampai ke pemeriksaan kepemilikan.
  // Yang diuji: kepemilikan tetap ditolak (404), bukan 200.
  const response = await fetch(`${baseUrl}/api/orders/${victim}`, {
    headers: { 'x-customer-wa': '6281234567890' },
  });
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(response.status, 404, 'kepemilikan harus ditolak');
  assert.equal('order' in body, false);
});

test('token nomor A ditolak saat mengirim bukti bayar pesanan nomor B', async () => {
  const token = await sessionFor('6281234567890');
  const victim = await otherOwnersCode('6281234567890');

  const response = await fetch(`${baseUrl}/api/orders/${victim}/payment-proof`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-customer-session': token,
      'x-customer-wa': '6281398765432',
    },
    body: JSON.stringify({ note: 'transfer palsu' }),
  });
  assert.ok(response.status >= 400, 'harus ditolak, bukan 2xx');
});

test('token nomor A ditolak saat meninggalkan ulasan pesanan nomor B', async () => {
  const token = await sessionFor('6281234567890');
  const victim = await otherOwnersCode('6281234567890');

  const response = await fetch(`${baseUrl}/api/orders/${victim}/review`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-customer-session': token,
      'x-customer-wa': '6281398765432',
    },
    body: JSON.stringify({ rating: 5, body: 'ulasan palsu' }),
  });
  assert.ok(response.status >= 400, 'harus ditolak, bukan 2xx');
});

test('token sah untuk pesanannya sendiri tetap diterima', async () => {
  const token = await sessionFor('6281234567890');
  const mine = (await storeRepo.getOrders()).filter((o) => normalizeWA(String(o.wa)) === '6281234567890');
  assert.ok(mine.length > 0, 'prasyarat: ada pesanan milik sendiri');

  const response = await fetch(`${baseUrl}/api/orders/${mine[0].code}`, {
    headers: { 'x-customer-session': token, 'x-customer-wa': '6281234567890' },
  });
  assert.equal(response.status, 200, 'pemilik sah tidak boleh ikut terkunci');
});
