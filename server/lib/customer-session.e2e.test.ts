/**
 * Uji end-to-end sesi pelanggan lewat HTTP sungguhan: sesi terbit, kuki
 * HttpOnly diset, dan token bisa dibuktikan pada request berikutnya.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-session-e2e-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { createApiApp } = await import('../app');
const { verifyCustomerSession, sessionMatchesWa } = await import('./customer-session');

const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('login pelanggan menerbitkan sesi yang dapat dibuktikan', async () => {
  const response = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '081234567890' }),
  });
  assert.equal(response.status, 200);

  const body = (await response.json()) as {
    orders?: unknown[];
    session?: { token: string; expiresAt: number } | null;
  };

  // Nomor ini punya pesanan contoh, jadi sesi wajib terbit.
  assert.ok(body.session, 'pelanggan dengan pesanan harus mendapat sesi');
  assert.equal(typeof body.session.token, 'string');
  assert.ok(body.session.expiresAt > Date.now());

  // Kuki harus HttpOnly supaya tidak bisa dicuri JavaScript.
  const cookie = response.headers.get('set-cookie') ?? '';
  assert.match(cookie, /intorma_customer=/, 'kuki sesi harus diset');
  assert.match(cookie, /HttpOnly/i, 'kuki wajib HttpOnly');
  assert.match(cookie, /SameSite=Lax/i);
  assert.equal(response.headers.get('cache-control'), 'no-store');

  // Token yang diterbitkan benar-benar membuktikan nomor pemiliknya.
  const session = verifyCustomerSession(body.session.token);
  assert.equal(session.ok, true);
  assert.equal(sessionMatchesWa(session, '081234567890'), true);
  assert.equal(sessionMatchesWa(session, '081299999999'), false);
});

test('nomor tanpa pesanan tidak mendapat sesi', async () => {
  const response = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '089999999999' }),
  });
  assert.equal(response.status, 200);
  const body = (await response.json()) as { session?: unknown; orders?: unknown[] };
  assert.equal(body.session, null, 'nomor acak tidak boleh mendapat token');
  assert.equal((response.headers.get('set-cookie') ?? '').includes('intorma_customer='), false);
});
