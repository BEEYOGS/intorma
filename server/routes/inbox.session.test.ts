/**
 * Uji bahwa sesi bertanda tangan benar-benar menggerbangi /api/inbox.
 * Inbox memuat pesan lintas-pesanan, jadi inilah yang paling berbahaya bila
 * identitas bisa dikarang.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-inbox-session-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { createApiApp } = await import('../app');
const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function inbox(headers: Record<string, string>) {
  const response = await fetch(`${baseUrl}/api/inbox`, { headers });
  return { status: response.status, body: (await response.json()) as { totalUnread?: number } };
}

test('inbox menolak request tanpa identitas sama sekali', async () => {
  const result = await inbox({});
  assert.equal(result.status, 403);
});

test('inbox menerima sesi bertanda tangan', async () => {
  const login = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '081234567890' }),
  });
  const { session } = (await login.json()) as { session: { token: string } };
  assert.ok(session?.token, 'prasyarat: sesi terbit');

  const result = await inbox({
    'x-customer-session': session.token,
    'x-customer-wa': '081234567890',
  });
  assert.equal(result.status, 200);
});

test('inbox menolak token yang dipalsukan meski header WA dikirim', async () => {
  const result = await inbox({
    'x-customer-session': 'palsu.token.xxxxx',
    'x-customer-wa': '081234567890',
  });
  assert.equal(result.status, 403, 'token rusak tidak boleh dibantu header tanpa bukti');
});

test('inbox menolak token sah yang dipasangkan dengan nomor lain', async () => {
  const login = await fetch(`${baseUrl}/api/customer/auth`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wa: '081234567890' }),
  });
  const { session } = (await login.json()) as { session: { token: string } };

  const result = await inbox({
    'x-customer-session': session.token,
    'x-customer-wa': '081299999999',
  });
  assert.equal(result.status, 403, 'token orang lain tidak boleh membuka inbox');
});
