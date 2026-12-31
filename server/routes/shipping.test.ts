/**
 * Verifikasi route ongkir & tracking Biteship + berat volumetrik Blood WASM.
 * Menguji jalur jujur tanpa API key (503 unconfigured, tanpa tarif palsu).
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-shipping-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'shipping-test-password';
process.env.ADMIN_SECRET = 'shipping-test-secret-0123456789abcdef';
delete process.env.BITESHIP_API_KEY;

const { bloodChargeableWeightGrams } = await import('../lib/blood-wasm');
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

test('blood-wasm menghitung berat volumetrik kurir Indonesia dengan tepat', async () => {
  const volWins = await bloodChargeableWeightGrams(500, 30, 20, 10);
  assert.equal(volWins.engine, 'blood-wasm');
  assert.equal(volWins.grams, 1000);

  const actualWins = await bloodChargeableWeightGrams(1800, 30, 20, 10);
  assert.equal(actualWins.engine, 'blood-wasm');
  assert.equal(actualWins.grams, 1800);

  const ceilVol = await bloodChargeableWeightGrams(0, 10, 10, 1);
  assert.equal(ceilVol.engine, 'blood-wasm');
  assert.equal(ceilVol.grams, 17);
});

test('endpoint /api/shipping/* jujur 503 saat BITESHIP_API_KEY belum diisi dan menegakkan validasi/auth', async () => {
  const statusRes = await fetch(`${baseUrl}/api/shipping/status`);
  assert.equal(statusRes.status, 200);
  const status = (await statusRes.json()) as {
    configured: boolean;
    provider: string;
    weightEngine: string;
  };
  assert.equal(status.configured, false);
  assert.equal(status.provider, 'biteship');
  assert.equal(status.weightEngine, 'blood-wasm');

  const badPostal = await fetch(`${baseUrl}/api/shipping/rates`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ destinationPostalCode: '123', weightGrams: 500 }),
  });
  assert.equal(badPostal.status, 400);

  const rates = await fetch(`${baseUrl}/api/shipping/rates`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      destinationPostalCode: '79123',
      weightGrams: 400,
      lengthCm: 30,
      widthCm: 20,
      heightCm: 10,
    }),
  });
  assert.equal(rates.status, 503);
  const ratesJson = (await rates.json()) as {
    ok: boolean;
    unconfigured: boolean;
    chargeableWeightGrams: number;
    weightEngine: string;
    pricing: unknown[];
  };
  assert.equal(ratesJson.ok, false);
  assert.equal(ratesJson.unconfigured, true);
  assert.equal(ratesJson.chargeableWeightGrams, 1000);
  assert.equal(ratesJson.weightEngine, 'blood-wasm');
  assert.deepEqual(ratesJson.pricing, []);

  const anonTrack = await fetch(`${baseUrl}/api/shipping/track/jne/RESI123`);
  assert.equal(anonTrack.status, 401);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'shipping-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const adminTrack = await fetch(`${baseUrl}/api/shipping/track/jne/RESI123`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(adminTrack.status, 503);
});
