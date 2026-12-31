/**
 * Verifikasi integrasi runtime Blood Lang WASM, Capability Registry,
 * dan Integration Center tanpa kredensial palsu.
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-cap-int-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'cap-int-test-password';
process.env.ADMIN_SECRET = 'cap-int-test-secret-0123456789abcdef';
delete process.env.BITESHIP_API_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.SENTRY_DSN;

const {
  bloodInboxCanSendRemote,
  bloodWaReceiptCode,
  bloodWaReceiptTransitionAllowed,
} = await import('./blood-wasm');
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

test('blood-wasm: guard receipt monotonik dan blokir catatan internal berjalan di WASM asli', async () => {
  const pending = await bloodWaReceiptCode(3, true, true, true);
  assert.equal(pending.engine, 'blood-wasm');
  assert.equal(pending.code, 0);

  const read = await bloodWaReceiptCode(3, false, true, false);
  assert.equal(read.engine, 'blood-wasm');
  assert.equal(read.code, 3);

  const up = await bloodWaReceiptTransitionAllowed(1, 3);
  assert.equal(up.engine, 'blood-wasm');
  assert.equal(up.allowed, true);

  const down = await bloodWaReceiptTransitionAllowed(3, 2);
  assert.equal(down.engine, 'blood-wasm');
  assert.equal(down.allowed, false);

  const oob = await bloodWaReceiptTransitionAllowed(1, 9);
  assert.equal(oob.engine, 'blood-wasm');
  assert.equal(oob.allowed, false);

  const noteBlocked = await bloodInboxCanSendRemote(true, true, true);
  assert.equal(noteBlocked.engine, 'blood-wasm');
  assert.equal(noteBlocked.allowed, false);

  const remoteOk = await bloodInboxCanSendRemote(false, true, true);
  assert.equal(remoteOk.engine, 'blood-wasm');
  assert.equal(remoteOk.allowed, true);
});

test('API /api/chat/capabilities dan /api/admin/integrations menegakkan auth serta status jujur', async () => {
  const anonCap = await fetch(`${baseUrl}/api/chat/capabilities`);
  assert.equal(anonCap.status, 401);

  const anonInt = await fetch(`${baseUrl}/api/admin/integrations`);
  assert.equal(anonInt.status, 401);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'cap-int-test-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}` };

  const capRes = await fetch(`${baseUrl}/api/chat/capabilities`, { headers });
  assert.equal(capRes.status, 200);
  const cap = (await capRes.json()) as {
    bloodEngine: string;
    internalNoteRemoteBlocked: boolean;
    capabilities: Array<{ key: string; layer: string }>;
  };
  assert.equal(cap.bloodEngine, 'blood-wasm');
  assert.equal(cap.internalNoteRemoteBlocked, true);
  assert.ok(cap.capabilities.some((c) => c.layer === 'app_native'));
  assert.ok(cap.capabilities.some((c) => c.layer === 'platform_limited'));

  const intRes = await fetch(`${baseUrl}/api/admin/integrations`, { headers });
  assert.equal(intRes.status, 200);
  const intText = await intRes.text();
  assert.ok(!intText.includes('cap-int-test-secret'), 'secret tidak boleh bocor ke response');
  const intJson = JSON.parse(intText) as {
    database: { ok: boolean; driver: string };
    providers: Array<{ id: string; status: string }>;
  };
  assert.equal(intJson.database.ok, true);
  assert.ok(intJson.providers.length >= 10);
  const biteship = intJson.providers.find((p) => p.id === 'biteship');
  assert.equal(biteship?.status, 'unconfigured');

  const testDb = await fetch(`${baseUrl}/api/admin/integrations/test/postgres`, {
    method: 'POST',
    headers,
  });
  assert.equal(testDb.status, 200);
  const testDbJson = (await testDb.json()) as { ok: boolean; provider: string; status: string };
  assert.equal(testDbJson.provider, 'postgres');
  assert.equal(testDbJson.ok, true);

  const testBiteship = await fetch(`${baseUrl}/api/admin/integrations/test/biteship`, {
    method: 'POST',
    headers,
  });
  assert.equal(testBiteship.status, 200);
  const testBiteshipJson = (await testBiteship.json()) as { ok: boolean; status: string };
  assert.equal(testBiteshipJson.ok, false);
  assert.equal(testBiteshipJson.status, 'unconfigured');

  const testUnknown = await fetch(`${baseUrl}/api/admin/integrations/test/tidak-ada`, {
    method: 'POST',
    headers,
  });
  assert.equal(testUnknown.status, 404);

  const bloodRes = await fetch(`${baseUrl}/api/admin/blood-status`, { headers });
  assert.equal(bloodRes.status, 200);
  const bloodJson = (await bloodRes.json()) as {
    loaded: boolean;
    engine: string;
    bytes: number;
    exports: string[];
  };
  assert.equal(bloodJson.loaded, true);
  assert.equal(bloodJson.engine, 'blood-wasm');
  assert.ok(bloodJson.bytes > 0);
  assert.ok(bloodJson.exports.includes('intorma_wa_receipt_transition_allowed'));
  assert.ok(bloodJson.exports.includes('intorma_inbox_can_send_remote'));
  assert.ok(bloodJson.exports.includes('intorma_chargeable_weight_g'));
});
