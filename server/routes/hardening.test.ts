/**
 * Phase 7 — Hardening.
 *
 * Tes ini mengeksekusi checklist review di `docs/INTORMA_SECURITY_NOTES.md`
 * terhadap API sungguhan (fallback JSON, tanpa database jaringan):
 * IDOR lintas pelanggan, eskalasi peran, XSS/oversize, idempotensi,
 * isolasi unread, preferensi, cursor pagination, dan endpoint admin.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-hardening-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'hardening-test-password';
process.env.ADMIN_SECRET = 'hardening-test-secret-0123456789abcdef';

const { createApiApp } = await import('../app');
const { MESSAGE_BODY_MAX } = await import('../../src/lib/messages');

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

interface Conversation {
  id: string;
  customer_wa: string;
  unread_count: number;
}

interface Message {
  id: string;
  body: string;
  sender: 'customer' | 'studio';
  client_message_id: string | null;
}

interface Body {
  error?: string;
  conversation?: Conversation;
  conversations?: Conversation[];
  message?: Message;
  messages?: Message[];
  created?: boolean;
  total?: number;
  items?: Array<{ id: string; kind: string; read_at: string | null }>;
  unread?: number;
  has_more?: boolean;
  next_cursor?: string | null;
  preferences?: { in_app_enabled: boolean; push_enabled: boolean };
  marked?: number;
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
  const body: Body = text ? (JSON.parse(text) as Body) : {};
  return { status: response.status, body };
}

async function createOrder(name: string, wa: string): Promise<void> {
  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name,
      wa,
      brief: `Spanduk uji hardening untuk ${name}, ukuran 300x200 bahan korea 440.`,
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
}

async function adminHeaders(): Promise<Record<string, string>> {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'hardening-test-password' }),
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  return { authorization: `Bearer ${login.body.token}` };
}

const waA = '081200000101';
const waB = '081200000102';

test('setup: dua pelanggan dengan pesanan', async () => {
  await createOrder('Pelanggan A', waA);
  await createOrder('Pelanggan B', waB);
});

test('tanpa identitas: semua endpoint chat/notifikasi menolak 401', async () => {
  const endpoints: Array<[string, string]> = [
    ['GET', '/api/chat/conversations'],
    ['GET', '/api/chat/unread'],
    ['POST', '/api/chat/conversations'],
    ['GET', '/api/chat/conversations/00000000-0000-4000-8000-000000000000'],
    ['GET', '/api/chat/conversations/00000000-0000-4000-8000-000000000000/messages'],
    ['POST', '/api/chat/conversations/00000000-0000-4000-8000-000000000000/messages'],
    ['POST', '/api/chat/conversations/00000000-0000-4000-8000-000000000000/read'],
    ['GET', '/api/notifications'],
    ['GET', '/api/notifications/unread-count'],
    ['POST', '/api/notifications/read-all'],
    ['GET', '/api/notifications/preferences'],
    ['PATCH', '/api/notifications/preferences'],
  ];
  for (const [method, path] of endpoints) {
    const response = await call(path, {
      method,
      body: method === 'GET' ? undefined : JSON.stringify({ body: 'halo' }),
    });
    assert.equal(response.status, 401, `${method} ${path} harus 401`);
  }
});

test('admin palsu dan token rusak ditolak', async () => {
  const forged = await call('/api/chat/conversations', {
    headers: { authorization: 'Bearer admin.forged.signature' },
  });
  assert.equal(forged.status, 401);
  const broken = await call('/api/notifications', {
    headers: { authorization: 'Bearer not-a-token' },
  });
  assert.equal(broken.status, 401);
});

test('IDOR: pelanggan B tidak dapat membaca atau menulis percakapan A', async () => {
  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ customerWa: waB, subject: 'Percobaan mengambil alih' }),
  });
  assert.equal(opened.status, 201);
  const conversationId = opened.body.conversation?.id ?? '';
  assert.ok(conversationId);
  // Server mengabaikan customerWa dari body pelanggan.
  assert.equal(opened.body.conversation?.customer_wa, '6281200000101');

  const readAsB = await call(`/api/chat/conversations/${conversationId}/messages`, {
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(readAsB.status, 404);
  assert.equal(readAsB.body.messages, undefined);

  const writeAsB = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waB },
    body: JSON.stringify({ body: 'Pesan dari pelanggan lain.' }),
  });
  assert.equal(writeAsB.status, 404);

  const readMarkAsB = await call(`/api/chat/conversations/${conversationId}/read`, {
    method: 'POST',
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(readMarkAsB.status, 404);

  const randomId = await call('/api/chat/conversations/not-a-uuid/messages', {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(randomId.status, 404);

  const listB = await call('/api/chat/conversations', { headers: { 'x-customer-wa': waB } });
  assert.equal(listB.status, 200);
  assert.equal(listB.body.conversations?.length, 0);
});

test('pelanggan tidak dapat mengirim pesan sebagai studio', async () => {
  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({}),
  });
  const conversationId = opened.body.conversation?.id ?? '';
  const sent = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: 'Saya studio sungguhan.', sender: 'studio', role: 'admin' }),
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.message?.sender, 'customer');

  const page = await call(`/api/chat/conversations/${conversationId}/messages`, {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(page.status, 200);
  assert.ok((page.body.messages ?? []).every((message) => message.sender === 'customer'));
});

test('payload berbahaya dan oversize ditolak tanpa merusak data', async () => {
  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({}),
  });
  const conversationId = opened.body.conversation?.id ?? '';

  const tooLong = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: 'x'.repeat(MESSAGE_BODY_MAX + 50) }),
  });
  assert.equal(tooLong.status, 400);

  const badClientId = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: 'Halo studio', clientMessageId: 'id dengan spasi!' }),
  });
  assert.equal(badClientId.status, 400);

  // HTML tetap disimpan sebagai teks; React meng-escape saat render.
  const html = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: '<img src=x onerror=alert(1)> halo', clientMessageId: 'xss-0001' }),
  });
  assert.equal(html.status, 201);
  assert.equal(html.body.message?.body, '<img src=x onerror=alert(1)> halo');

  const script = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ body: '<script>alert(1)</script>' }),
  });
  assert.equal(script.status, 201);
  // Nilai dikembalikan sebagai string JSON, bukan dieksekusi server.
  assert.match(script.body.message?.body ?? '', /^<script>alert\(1\)<\/script>$/);
});

test('idempotensi: retry klien tidak menggandakan pesan', async () => {
  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waB },
    body: JSON.stringify({}),
  });
  const conversationId = opened.body.conversation?.id ?? '';
  const payload = JSON.stringify({ body: 'Pesan yang dikirim dua kali.', clientMessageId: 'retry-0001' });
  const first = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waB },
    body: payload,
  });
  const second = await call(`/api/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': waB },
    body: payload,
  });
  assert.equal(first.body.created, true);
  assert.equal(second.body.created, false);
  assert.equal(second.body.message?.id, first.body.message?.id);

  const page = await call(`/api/chat/conversations/${conversationId}/messages`, {
    headers: { 'x-customer-wa': waB },
  });
  const duplicates = (page.body.messages ?? []).filter(
    (message) => message.client_message_id === 'retry-0001',
  );
  assert.equal(duplicates.length, 1);
});

test('unread dan notifikasi hanya terlihat oleh penerima', async () => {
  const admin = await adminHeaders();
  const list = await call('/api/chat/conversations', { headers: admin });
  const conversations = list.body.conversations ?? [];
  assert.ok(conversations.length >= 2);
  const target = conversations[0];
  assert.ok(target);

  const reply = await call(`/api/chat/conversations/${target.id}/messages`, {
    method: 'POST',
    headers: admin,
    body: JSON.stringify({ body: 'Balasan studio untuk pengujian unread.' }),
  });
  assert.equal(reply.status, 201);

  const ownerWa = target.customer_wa;
  const otherWa = ownerWa === '6281200000101' ? '6281200000102' : '6281200000101';

  const ownerUnread = await call('/api/chat/unread', { headers: { 'x-customer-wa': ownerWa } });
  assert.equal(ownerUnread.status, 200);
  assert.ok((ownerUnread.body.total ?? 0) >= 1);

  const otherUnread = await call('/api/chat/unread', { headers: { 'x-customer-wa': otherWa } });
  assert.equal(otherUnread.status, 200);
  assert.equal(otherUnread.body.total, 0);

  const ownerNotifications = await call('/api/notifications', {
    headers: { 'x-customer-wa': ownerWa },
  });
  assert.equal(ownerNotifications.status, 200);
  assert.ok((ownerNotifications.body.items ?? []).every((item) => item.kind === 'chat'));

  const adminNotifications = await call('/api/notifications', { headers: admin });
  assert.ok((adminNotifications.body.unread ?? 0) >= 1);

  const markForeign = await call('/api/notifications/1/read', {
    method: 'POST',
    headers: { 'x-customer-wa': otherWa },
  });
  // Validasi bentuk ID berjalan lebih dulu (400), dan notifikasi milik orang
  // lain tidak pernah dikonfirmasi keberadaannya (400/404, bukan 200).
  assert.ok(
    [400, 404].includes(markForeign.status),
    `notifikasi asing harus ditolak, dapat ${markForeign.status}`,
  );

  const badId = await call('/api/notifications/%20/read', {
    method: 'POST',
    headers: { 'x-customer-wa': ownerWa },
  });
  assert.equal(badId.status, 400);
});

test('cursor pagination konsisten dan tidak menggandakan pesan', async () => {
  const admin = await adminHeaders();
  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: admin,
    body: JSON.stringify({ customerWa: waA }),
  });
  assert.equal(opened.status, 201);
  const conversationId = opened.body.conversation?.id ?? '';

  for (let index = 0; index < 7; index += 1) {
    const sent = await call(`/api/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: admin,
      body: JSON.stringify({ body: `Pesan urut ke-${index + 1} untuk pagination.` }),
    });
    assert.equal(sent.status, 201);
  }

  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ limit: '3' });
    if (cursor) query.set('before', cursor);
    const response = await call(
      `/api/chat/conversations/${conversationId}/messages?${query.toString()}`,
      { headers: admin },
    );
    assert.equal(response.status, 200);
    for (const message of response.body.messages ?? []) {
      assert.ok(!seen.has(message.id), 'pesan tidak boleh muncul di dua halaman');
      seen.add(message.id);
    }
    if (!response.body.has_more) break;
    cursor = response.body.next_cursor ?? null;
    assert.ok(cursor, 'next_cursor wajib ada saat has_more');
  }
  assert.ok(seen.size >= 7);

  const invalidLimit = await call(`/api/chat/conversations/${conversationId}/messages?limit=9999`, {
    headers: admin,
  });
  assert.equal(invalidLimit.status, 200);
  assert.ok((invalidLimit.body.messages?.length ?? 0) <= 60);
});

test('preferensi: minimal satu kanal aktif dan hanya mengubah milik sendiri', async () => {
  const impossible = await call('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ in_app_enabled: false, push_enabled: false }),
  });
  assert.equal(impossible.status, 403);

  const patched = await call('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ push_enabled: false }),
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.preferences?.push_enabled, false);
  assert.equal(patched.body.preferences?.in_app_enabled, true);

  const otherRead = await call('/api/notifications/preferences', {
    headers: { 'x-customer-wa': waB },
  });
  assert.equal(otherRead.status, 200);
  assert.equal(otherRead.body.preferences?.push_enabled, true);

  const restored = await call('/api/notifications/preferences', {
    method: 'PATCH',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({ push_enabled: true }),
  });
  assert.equal(restored.body.preferences?.push_enabled, true);
});
