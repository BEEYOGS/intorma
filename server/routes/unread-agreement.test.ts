/**
 * Badge lonceng tidak boleh berbeda dengan daftar kotak masuk.
 *
 * Dulu `/api/chat/unread` hanya menghitung pesan chat, sementara `/api/inbox`
 * menghitung pesan pesanan. Akibatnya pelanggan yang punya balasan studio
 * melihat badge 0 dan tidak pernah diberi tahu. Tes ini mengunci kesepakatan
 * kedua endpoint.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-unread-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
// Login admin memakai `password` (ADMIN_PASSWORD env atau hash di DB), bukan ADMIN_SECRET.
const ADMIN_PASSWORD = 'unread-test-password-123';
process.env.ADMIN_PASSWORD = ADMIN_PASSWORD;
process.env.ADMIN_SECRET = 'unread-test-admin-secret';

const { createApiApp } = await import('../app');
const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

const CUSTOMER = '6281200000011';
const OTHER = '6281299999999';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, init);
  return (await response.json()) as T;
}

async function adminAuth() {
  const login = await call<{ token: string }>('/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  assert.ok(login.token, 'login admin harus memberi token');
  return { authorization: `Bearer ${login.token}`, 'content-type': 'application/json' };
}

async function unread(headers: Record<string, string>) {
  const [inbox, chat] = await Promise.all([
    call<{ totalUnread: number }>('/api/inbox', { headers }),
    call<{ total: number; chat: number; order: number }>('/api/chat/unread', { headers }),
  ]);
  return { inbox: inbox.totalUnread, chat };
}

test('pesan studio ke pesanan muncul di badge, bukan hanya di daftar inbox', async () => {
  const created = await call<{ order: { code: string } }>('/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Unread',
      wa: CUSTOMER,
      brief: 'Pesanan uji untuk memastikan badge lonceng menghitung pesan studio.',
      qty: 1,
      designAck: true,
    }),
  });
  assert.ok(created.order?.code, 'pesanan uji harus terbuat');
  const orderCode = created.order.code;

  const auth = await adminAuth();
  await call(`/api/orders/${orderCode}/messages`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ body: 'Balasan studio untuk pengujian badge.', sender: 'studio' }),
  });

  const before = await unread({ 'x-customer-wa': CUSTOMER });
  assert.ok(before.inbox > 0, 'inbox harus melihat pesan belum dibaca');
  assert.equal(before.chat.total, before.inbox, 'badge harus sama dengan daftar inbox');
  assert.equal(before.chat.order, before.inbox, 'rincian order harus terisi');
  assert.equal(before.chat.chat, 0, 'belum ada pesan chat di percakapan ini');

  // Setelah dibuka, keduanya harus kembali nol — bukan hanya salah satu.
  await fetch(`${baseUrl}/api/orders/${orderCode}/messages/read`, {
    method: 'PATCH',
    headers: { 'x-customer-wa': CUSTOMER },
  });
  const done = await unread({ 'x-customer-wa': CUSTOMER });
  assert.equal(done.inbox, 0);
  assert.equal(done.chat.total, 0, 'badge harus ikut nol setelah dibaca');
});

test('pelanggan lain tidak ikut menghitung pesan orang ini', async () => {
  const other = await unread({ 'x-customer-wa': OTHER });
  assert.equal(other.inbox, 0);
  assert.equal(other.chat.total, 0, 'kebocoran hitungan lintas pelanggan');
});

test('admin memakai jalur yang sama', async () => {
  const auth = await adminAuth();
  const result = await unread({ authorization: auth.authorization });
  assert.equal(result.chat.total, result.inbox, 'badge admin harus sama dengan inbox admin');
});
