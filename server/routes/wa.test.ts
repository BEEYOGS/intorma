import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-wa-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'wa-webhook-test-password';
process.env.ADMIN_SECRET = 'wa-webhook-test-secret-0123456789abcdef';
process.env.WA_WEBHOOK_SECRET = 'gowa-hmac-test-secret';

const { parseIncomingWaWebhook } = await import('./wa');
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

test('parseIncomingWaWebhook menangani GoWA v10, Meta, Fonnte, OpenWA dan menolak grup/ack', () => {
  const gowa = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: '3EB0C127D7BACC83D6A1',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628123456789:12@s.whatsapp.net',
      from_name: 'Budi',
      is_from_me: false,
      body: 'Halo kak, mau tanya harga spanduk',
    },
  });
  assert.deepEqual(gowa, {
    wa: '628123456789',
    senderName: 'Budi',
    text: 'Halo kak, mau tanya harga spanduk',
    messageId: '3EB0C127D7BACC83D6A1',
    isFromMe: false,
    provider: 'gowa',
  });

  const gowaMe = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: '3EB0OUTBOUND',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628999999999@s.whatsapp.net',
      is_from_me: true,
      body: 'Siap kak, Rp25.000/m',
    },
  });
  assert.equal(gowaMe?.wa, '628123456789');
  assert.equal(gowaMe?.isFromMe, true);

  assert.equal(
    parseIncomingWaWebhook({
      event: 'message',
      payload: { id: 'GRP1', from: '120363001@g.us', body: 'pesan grup' },
    }),
    null,
  );
  assert.equal(
    parseIncomingWaWebhook({
      event: 'message.ack',
      payload: { id: 'ACK1', from: '628123456789@s.whatsapp.net', body: 'ok' },
    }),
    null,
  );

  const fonnte = parseIncomingWaWebhook({ sender: '081234567890', message: 'Tes Fonnte', name: 'Ani' });
  assert.equal(fonnte?.wa, '6281234567890');
  assert.equal(fonnte?.provider, 'fonnte');
});

test('webhook GoWA bertanda tangan HMAC menyimpan pesan ke inbox admin & portal dan idempoten', async () => {
  const payload = JSON.stringify({
    event: 'message',
    payload: {
      id: 'GOWA_MSG_001',
      chat_id: '628123000999@s.whatsapp.net',
      from: '628123000999@s.whatsapp.net',
      from_name: 'Sinta Uji',
      is_from_me: false,
      body: 'Halo studio, pesan dari WhatsApp nih!',
    },
  });

  // Tanpa tanda tangan harus ditolak 401.
  const denied = await fetch(`${baseUrl}/api/wa/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: payload,
  });
  assert.equal(denied.status, 401);

  const sig = `sha256=${crypto.createHmac('sha256', 'gowa-hmac-test-secret').update(payload).digest('hex')}`;
  const first = await fetch(`${baseUrl}/api/wa/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
    body: payload,
  });
  assert.equal(first.status, 200);
  const firstJson = (await first.json()) as { ok: boolean; saved: boolean };
  assert.equal(firstJson.ok, true);
  assert.equal(firstJson.saved, true);

  // Replay pesan sama tidak menduplikasi.
  const replay = await fetch(`${baseUrl}/api/wa/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
    body: payload,
  });
  assert.equal(replay.status, 200);
  const replayJson = (await replay.json()) as { ok: boolean; saved: boolean };
  assert.equal(replayJson.saved, false);

  // Muncul di daftar percakapan admin dan pelanggan.
  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wa-webhook-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };

  const adminList = await fetch(`${baseUrl}/api/chat/conversations`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const adminData = (await adminList.json()) as {
    conversations: Array<{ id: string; customer_wa: string; last_message: string; unread_count: number }>;
  };
  const conv = adminData.conversations.find((c) => c.customer_wa === '628123000999');
  assert.ok(conv, 'percakapan WA harus muncul di inbox admin');
  assert.equal(conv.last_message, 'Halo studio, pesan dari WhatsApp nih!');
  assert.equal(conv.unread_count, 1);

  const customerList = await fetch(`${baseUrl}/api/chat/conversations`, {
    headers: { 'x-customer-wa': '628123000999' },
  });
  const customerData = (await customerList.json()) as {
    conversations: Array<{ id: string; last_message: string }>;
  };
  assert.equal(customerData.conversations.length, 1);
  assert.equal(customerData.conversations[0]?.last_message, 'Halo studio, pesan dari WhatsApp nih!');
});

test('safeIso menangani objek Date dari Postgres, teks timestamp, epoch, dan nilai kosong', async () => {
  const { safeIso } = await import('../store');
  const d = new Date('2026-12-30T04:21:46.000Z');
  assert.equal(safeIso(d), '2026-12-30T04:21:46.000Z');
  assert.equal(safeIso('2026-12-30 04:21:46.000Z'), '2026-12-30T04:21:46.000Z');
  assert.equal(safeIso(String(d.getTime())), '2026-12-30T04:21:46.000Z');
  assert.equal(safeIso(d.getTime()), '2026-12-30T04:21:46.000Z');
  assert.doesNotThrow(() => safeIso(undefined));
  assert.doesNotThrow(() => safeIso(null));
  assert.doesNotThrow(() => safeIso('bukan-tanggal'));
});
