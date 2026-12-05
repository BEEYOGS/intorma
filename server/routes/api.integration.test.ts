/**
 * Uji integrasi HTTP untuk endpoint yang menegakkan aturan bisnis:
 * - POST /api/quote  → harga dihitung server, bukan dari browser
 * - GET  /api/orders/:code → kepemilikan pesanan & anti-enumerasi
 *
 * Store diarahkan ke direktori sementara supaya data dev (.data) tidak tersentuh.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { calculateQuote } from '../../src/lib/pricing';
import { INITIAL_SERVICES } from '../../src/lib/catalog-data';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-api-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
process.env.NODE_ENV = 'test';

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

interface QuotePayload {
  serviceId: string;
  serviceName: string;
  price: number;
  subtotal: number;
  discount: number;
  total: number;
  promoCode: string | null;
  promoError: string | null;
  unit: string;
  lines: Array<{ label: string; amount: number }>;
  snapshot: { summary: string; total: number };
}

interface ApiError {
  error?: string;
  needsWa?: boolean;
  priceOnRequest?: boolean;
}

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;
  return { status: response.status, body, headers: response.headers };
}

async function quote(payload: Record<string, unknown>) {
  return call('/api/quote', { method: 'POST', body: JSON.stringify(payload) });
}

const service = (id: string) => {
  const found = INITIAL_SERVICES.find((candidate) => candidate.id === id);
  assert.ok(found, `layanan ${id} harus ada di katalog awal`);
  return found;
};

test('POST /api/quote menolak permintaan tanpa serviceId', async () => {
  const result = await quote({});
  assert.equal(result.status, 400);
  assert.match((result.body as ApiError).error ?? '', /serviceId/i);
});

test('POST /api/quote menolak layanan yang tidak dikenal', async () => {
  const result = await quote({ serviceId: 'layanan-hantu' });
  assert.equal(result.status, 404);
});

test('POST /api/quote memakai mesin harga yang sama dengan kalkulator klien', async () => {
  const input = { widthCm: 300, heightCm: 200, selected: { bahan: ['korea440'] } };
  const expected = calculateQuote(service('spanduk-flexi'), input);
  assert.ok(expected.price != null);

  const result = await quote({ serviceId: 'spanduk-flexi', ...input });
  assert.equal(result.status, 200);
  const { quote: payload } = result.body as { quote: QuotePayload };

  assert.equal(payload.price, expected.price);
  assert.equal(payload.total, expected.price);
  assert.equal(payload.discount, 0);
  assert.equal(payload.snapshot.total, expected.price);
  assert.ok(payload.snapshot.summary.length > 0);
  assert.equal(
    payload.lines.reduce((sum, line) => sum + line.amount, 0),
    payload.price,
    'rincian baris harus berjumlah sama dengan total harga',
  );
});

test('POST /api/quote menegakkan minimum jumlah dari katalog', async () => {
  const tooFew = await quote({ serviceId: 'stiker-label', qty: 10 });
  assert.equal(tooFew.status, 400);
  assert.match((tooFew.body as ApiError).error ?? '', /minimal 100 lembar/i);

  const valid = await quote({ serviceId: 'stiker-label', qty: 100 });
  assert.equal(valid.status, 200);
  const { quote: payload } = valid.body as { quote: QuotePayload };
  assert.equal(payload.total, 100 * Number(service('stiker-label').price_from));
});

test('POST /api/quote menghitung promo di server dan tidak memercayai klien', async () => {
  const discounted = await quote({
    serviceId: 'spanduk-flexi',
    widthCm: 300,
    heightCm: 200,
    selected: { bahan: ['korea440'] },
    promoCode: 'hemat10',
  });
  assert.equal(discounted.status, 200);
  const { quote: payload } = discounted.body as { quote: QuotePayload };
  assert.equal(payload.promoCode, 'HEMAT10');
  assert.equal(payload.discount, Math.round(payload.price * 0.1));
  assert.equal(payload.total, payload.price - payload.discount);

  const invalid = await quote({ serviceId: 'stiker-label', qty: 100, promoCode: 'TIDAKADA' });
  assert.equal(invalid.status, 200);
  const { quote: invalidPayload } = invalid.body as { quote: QuotePayload };
  assert.equal(invalidPayload.discount, 0);
  assert.ok(invalidPayload.promoError);
});

test('POST /api/quote menandai layanan yang harganya sesuai brief', async () => {
  const result = await quote({ serviceId: 'lain' });
  assert.equal(result.status, 422);
  assert.equal((result.body as ApiError).priceOnRequest, true);
});

test('pelacakan pesanan menolak permintaan tanpa identitas, salah nomor, dan kode asing', async () => {
  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name: 'Uji Integrasi',
      wa: '081234567890',
      brief: 'Spanduk uji integrasi ukuran 300x200 bahan korea 440.',
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string; price: number; wa: string } };
  assert.match(order.code, /^INT-[A-Z0-9]+$/);

  const anonymous = await call(`/api/orders/${order.code}`);
  assert.equal(anonymous.status, 401);
  assert.equal((anonymous.body as ApiError).needsWa, true);

  const wrongWa = await call(`/api/orders/${order.code}`, {
    headers: { 'x-customer-wa': '081299999999' },
  });
  assert.equal(wrongWa.status, 404);

  const unknownCode = await call('/api/orders/INT-999999999', {
    headers: { 'x-customer-wa': '081299999999' },
  });
  assert.equal(unknownCode.status, 404);
  assert.equal(
    (wrongWa.body as ApiError).error,
    (unknownCode.body as ApiError).error,
    'pesan 404 harus seragam agar kode pesanan tidak bisa ditebak',
  );

  const owner = await call(`/api/orders/${order.code}`, {
    headers: { 'x-customer-wa': '081234567890' },
  });
  assert.equal(owner.status, 200);
  assert.equal(owner.headers.get('cache-control'), 'no-store');
  const tracked = (owner.body as { order: Record<string, unknown> }).order;
  assert.equal(tracked.code, order.code);
  assert.equal('internal_note' in tracked, false, 'catatan internal tidak boleh ikut terkirim');
});
