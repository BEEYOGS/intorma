/**
 * Uji integrasi percakapan umum dan notification center.
 * Fokus: otorisasi lintas pelanggan, idempotensi pesan, unread, dan preferensi.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-chat-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'chat-integration-password';
process.env.ADMIN_SECRET = 'chat-integration-secret-0123456789abcdef';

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

interface ApiBody {
  error?: string;
  conversation?: { id: string; customer_wa: string; unread_count: number };
  conversations?: Array<{ id: string; customer_wa: string; unread_count: number }>;
  message?: { id: string; body: string; client_message_id: string | null };
  created?: boolean;
  total?: number;
  items?: Array<{ id: string; kind: string; read_at: string | null }>;
  unread?: number;
  preferences?: { in_app_enabled: boolean; push_enabled: boolean };
  token?: string;
  order?: { code: string };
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
  const body: ApiBody = text ? (JSON.parse(text) as ApiBody) : {};
  return { status: response.status, body };
}

async function createOrder(name: string, wa: string): Promise<string> {
  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name,
      wa,
      brief: `Spanduk uji percakapan untuk ${name}, ukuran 300x200 bahan korea 440.`,
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
  assert.ok(created.body.order?.code);
  return created.body.order.code;
}

test('percakapan dan notifikasi menegakkan kepemilikan pelanggan serta idempotensi', async () => {
  const waA = '081200000001';
  const waB = '081200000002';
  await createOrder('Pelanggan A', waA);
  await createOrder('Pelanggan B', waB);

  const anonymous = await call('/api/chat/conversations');
  assert.equal(anonymous.status, 401);

  const openedA = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ customerWa: waB }),
  });
  assert.equal(openedA.status, 201);
  assert.equal(openedA.body.conversation?.customer_wa, '6281200000001');
  const conversationId = openedA.body.conversation?.id;
  assert.ok(conversationId);

  const listB = await call('/api/chat/conversations', {
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(listB.status, 200);
  assert.equal(listB.body.conversations?.length, 0);

  const stolen = await call(`/api/chat/conversations/${conversationId}/messages`, {
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(stolen.status, 404);

  const emptyMessage = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: ' ', clientMessageId: 'client-msg-0001' }),
  });
  assert.equal(emptyMessage.status, 400);

  const first = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({
      body: 'Halo, saya ingin menanyakan progres pesanan.',
      clientMessageId: 'client-msg-0001',
    }),
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.created, true);
  assert.ok(first.body.message?.id);

  const duplicate = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({
      body: 'Halo, saya ingin menanyakan progres pesanan.',
      clientMessageId: 'client-msg-0001',
    }),
  });
  assert.equal(duplicate.status, 201);
  assert.equal(duplicate.body.created, false);
  assert.equal(duplicate.body.message?.id, first.body.message?.id);

  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'chat-integration-password' }),
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  const adminHeaders = { authorization: `Bearer ${login.body.token}` };

  const adminList = await call('/api/chat/conversations', { headers: adminHeaders });
  assert.equal(adminList.status, 200);
  const adminConversation = adminList.body.conversations?.find(
    (conversation) => conversation.id === conversationId,
  );
  assert.ok(adminConversation);
  assert.equal(adminConversation.unread_count, 1);

  const adminNotifications = await call('/api/notifications', { headers: adminHeaders });
  assert.equal(adminNotifications.status, 200);
  assert.ok((adminNotifications.body.items?.length ?? 0) >= 1);
  assert.ok((adminNotifications.body.unread ?? 0) >= 1);

  const reply = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      body: 'Halo, progres pesanan sedang kami cek ya.',
      clientMessageId: 'admin-msg-0001',
    }),
  });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.created, true);

  const customerList = await call('/api/chat/conversations', {
    headers: { 'x-customer-wa': waA },
  });
  const customerConversation = customerList.body.conversations?.find(
    (conversation) => conversation.id === conversationId,
  );
  assert.equal(customerConversation?.unread_count, 1);

  const read = await call(`/api/chat/conversations/${conversationId}/read`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(read.status, 200);

  const afterRead = await call('/api/chat/conversations', {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(
    afterRead.body.conversations?.find((conversation) => conversation.id === conversationId)
      ?.unread_count,
    0,
  );

  const impossiblePrefs = await call('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ in_app_enabled: false, push_enabled: false }),
  });
  assert.equal(impossiblePrefs.status, 403);

  const prefs = await call('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ in_app_enabled: true, push_enabled: false }),
  });
  assert.equal(prefs.status, 200);
  assert.equal(prefs.body.preferences?.push_enabled, false);

  const readAll = await call('/api/notifications/read-all', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(readAll.status, 200);
  const unread = await call('/api/notifications/unread-count', {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(unread.body.total, 0);
});
