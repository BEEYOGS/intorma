import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-public-track-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-secret-panjang-untuk-uji-32-karakter';

const { createApiApp } = await import('../app');
const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('POST /api/orders menerbitkan trackingToken dan GET /api/track/:token menyamarkan PII', async () => {
  const createdRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name: 'Budi Singkawang',
      wa: '081234567890',
      brief: 'Brief rahasia pelanggan untuk spanduk 300x100.',
      widthCm: 300,
      heightCm: 100,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(createdRes.status, 201);
  const created = (await createdRes.json()) as {
    order: { code: string };
    trackingToken?: string;
    trackingUrl?: string;
  };
  assert.match(created.trackingToken ?? '', /^[0-9a-f]{32}$/);
  assert.equal(created.trackingUrl, `/track/${created.trackingToken}`);

  const trackRes = await fetch(`${baseUrl}/api/track/${created.trackingToken}`);
  assert.equal(trackRes.status, 200);
  assert.equal(trackRes.headers.get('cache-control'), 'no-store');
  const body = (await trackRes.json()) as Record<string, any>;
  assert.equal(body.order.code, created.order.code);
  assert.equal(body.order.wa, undefined);
  assert.equal(body.order.brief, undefined);
  assert.equal(body.order.admin_note, undefined);
  assert.equal(body.timeline.length, 8);
  assert.equal(body.timeline[0].key, 'payment');

  const invalidRes = await fetch(`${baseUrl}/api/track/not-hex`);
  assert.equal(invalidRes.status, 400);

  const missingRes = await fetch(`${baseUrl}/api/track/${'a'.repeat(32)}`);
  assert.equal(missingRes.status, 404);
});
