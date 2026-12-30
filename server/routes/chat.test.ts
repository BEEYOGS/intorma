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
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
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
  conversations?: Array<{ id: string; customer_wa: string; unread_count: number; last_message: string }>;
  message?: {
    id: string;
    body: string;
    client_message_id: string | null;
    attachment?: { code: string; name: string; mime: string; size: number; url: string } | null;
  };
  messages?: Array<{
    id: string;
    body: string;
    attachment?: { code: string; name: string; mime: string; size: number; url: string } | null;
  }>;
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

test('lampiran chat: kepemilikan berkas, pesan lampiran-saja, dan URL bertanda tangan', async () => {
  const waA = '081200000011';
  const waB = '081200000012';
  await createOrder('Pelanggan Lampiran', waA);
  await createOrder('Pelanggan Lain', waB);

  const { storeRepo } = await import('../store');
  await storeRepo.recordUpload({
    code: 'uOWN0001',
    file_name: 'desain-final.png',
    mime: 'image/png',
    size: 2048,
    drive_file_id: null,
    drive_web_link: null,
    owner_wa: '6281200000011',
    claimable_until: null,
  });
  await storeRepo.recordUpload({
    code: 'uFOR0001',
    file_name: 'bukan-milik.png',
    mime: 'image/png',
    size: 512,
    drive_file_id: null,
    drive_web_link: null,
    owner_wa: '6281200000012',
    claimable_until: null,
  });

  const opened = await call('/api/chat/conversations', {
    method: 'POST',
    headers: { 'x-customer-wa': waA },
    body: JSON.stringify({}),
  });
  assert.equal(opened.status, 201);
  const conversationId = opened.body.conversation?.id;
  assert.ok(conversationId);
  const send = (payload: Record<string, unknown>, headers: Record<string, string> = { 'x-customer-wa': waA }) =>
    call(`/api/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

  // Kode lampiran formatnya tidak sah.
  const badCode = await send({ body: 'lihat ini', attachmentCode: '!! bukan kode !!', clientMessageId: 'attach-0001' });
  assert.equal(badCode.status, 400);

  // Berkas tidak ada.
  const missing = await send({ body: 'lihat ini', attachmentCode: 'uMISSING', clientMessageId: 'attach-0002' });
  assert.equal(missing.status, 404);

  // Berkas milik pelanggan lain: ditolak meski pemanggil anggota percakapan.
  const stolen = await send({ body: 'lihat ini', attachmentCode: 'uFOR0001', clientMessageId: 'attach-0003' });
  assert.equal(stolen.status, 403);
  assert.ok((stolen.body.error ?? '').includes('milik'));

  // Berkas milik sendiri + body kosong: pesan lampiran-saja harus diterima.
  const sent = await send({ body: ' ', attachmentCode: 'uOWN0001', clientMessageId: 'attach-0004' });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.created, true);
  assert.equal(sent.body.message?.attachment?.code, 'uOWN0001');
  assert.equal(sent.body.message?.attachment?.name, 'desain-final.png');
  assert.equal(sent.body.message?.attachment?.size, 2048);
  assert.match(
    sent.body.message?.attachment?.url ?? '',
    /^\/api\/upload\/uOWN0001\?t=[0-9a-f]{32}$/,
    'URL lampiran harus bertanda tangan HMAC',
  );

  // Tanpa lampiran, body kosong tetap ditolak (regresi validasi lama).
  const emptyNoAttachment = await send({ body: ' ', clientMessageId: 'attach-0005' });
  assert.equal(emptyNoAttachment.status, 400);

  // Idempotensi tetap berlaku untuk pesan berlampiran.
  const replay = await send({ body: ' ', attachmentCode: 'uOWN0001', clientMessageId: 'attach-0004' });
  assert.equal(replay.status, 201);
  assert.equal(replay.body.created, false);
  assert.equal(replay.body.message?.id, sent.body.message?.id);

  // Riwayat pesan memuat lampiran dengan URL bertanda tangan, dan daftar
  // percakapan menampilkan label "Lampiran: ..." untuk pesan tanpa teks.
  const history = await call(`/api/chat/conversations/${conversationId}/messages`, {
    headers: { 'x-customer-wa': waA },
  });
  assert.equal(history.status, 200);
  const withAttachment = history.body.messages?.find((m) => m.attachment);
  assert.equal(withAttachment?.attachment?.code, 'uOWN0001');
  assert.match(withAttachment?.attachment?.url ?? '', /^\/api\/upload\//);

  const list = await call('/api/chat/conversations', { headers: { 'x-customer-wa': waA } });
  const summary = list.body.conversations?.find((c) => c.id === conversationId);
  assert.equal(summary?.last_message, 'Lampiran: desain-final.png');

  // Tautan bertanda tangan diterima (bukan 403). Berkas ini tidak punya
  // drive_file_id dan lingkungan uji tidak punya Drive, jadi jalurnya berhenti
  // di 503 "penyimpanan belum dikonfigurasi" — bukan 404 "file tidak ada",
  // dan bukan 502 "gagal mengambil dari Drive" (keduanya menyesatkan saat
  // debug: yang rusak adalah konfigurasi, bukan berkasnya). Tanpa tanda tangan
  // tetap 403, karena pemeriksaan tanda tangan berjalan lebih dulu.
  const signed = await fetch(`${baseUrl}${sent.body.message?.attachment?.url}`);
  assert.equal(signed.status, 503);
  const unsigned = await fetch(`${baseUrl}/api/upload/uOWN0001`);
  assert.equal(unsigned.status, 403);

  // Admin boleh melampirkan berkas milik pelanggan di percakapan itu.
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'chat-integration-password' }),
  });
  assert.equal(login.status, 200);
  const adminAttach = await send(
    { body: 'Berkasnya sudah kami terima, dicek ya.', attachmentCode: 'uOWN0001', clientMessageId: 'attach-0006' },
    { authorization: `Bearer ${login.body.token}` },
  );
  assert.equal(adminAttach.status, 201);
  assert.equal(adminAttach.body.message?.attachment?.code, 'uOWN0001');
});

test('pesan pesanan tersinkron otomatis ke /api/chat tanpa double-count unread dan ikut terbaca', async () => {
  const wa = '081200000099';
  const orderCode = await createOrder('Pelanggan Sync', wa);

  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'chat-integration-password' }),
  });
  const adminHeaders = { authorization: `Bearer ${login.body.token}` };

  // Ukur unread sebelum mengirim pesan pesanan (tes sebelumnya berbagi dataDir).
  const beforeUnreadRes = await fetch(`${baseUrl}/api/chat/unread`, { headers: adminHeaders });
  const beforeUnread = (await beforeUnreadRes.json()) as { total: number; chat: number; order: number };

  // Pesan dikirim lewat jalur lama /api/orders/:code/messages
  const orderMsg = await call(`/api/orders/${orderCode}/messages`, {
    method: 'POST',
    headers: { 'x-customer-wa': wa },
    body: JSON.stringify({ body: 'Halo dari ruang kerja pesanan!' }),
  });
  assert.equal(orderMsg.status, 201);

  // Harus langsung muncul di daftar chat admin (tanpa loncat ke /lacak)
  const adminList = await call('/api/chat/conversations', { headers: adminHeaders });
  const conv = adminList.body.conversations?.find((c) => c.customer_wa === '6281200000099');
  assert.ok(conv, 'percakapan dari pesan pesanan harus tampil di /admin/pesan');
  assert.equal(conv.last_message, 'Halo dari ruang kerja pesanan!');
  assert.equal(conv.unread_count, 0, 'baris cermin ord- tidak boleh dihitung ganda di chat unread');

  // Unread total naik tepat +1 (hanya dari order_messages, bukan ganda di chat)
  const adminUnread = await fetch(`${baseUrl}/api/chat/unread`, { headers: adminHeaders });
  const unreadJson = (await adminUnread.json()) as { total: number; chat: number; order: number };
  assert.equal(unreadJson.chat, beforeUnread.chat);
  assert.equal(unreadJson.order, beforeUnread.order + 1);
  assert.equal(unreadJson.total, beforeUnread.total + 1);

  // Isi thread chat berisi pesan pesanan tersebut
  const msgs = await call(`/api/chat/conversations/${conv.id}/messages`, { headers: adminHeaders });
  assert.ok(msgs.body.messages?.some((m) => m.body === 'Halo dari ruang kerja pesanan!'));

  // Membaca thread di /admin/pesan ikut menandai order_messages sebagai terbaca
  const read = await call(`/api/chat/conversations/${conv.id}/read`, {
    method: 'POST',
    headers: adminHeaders,
  });
  assert.equal(read.status, 200);
  const inboxAfter = await fetch(`${baseUrl}/api/inbox`, { headers: adminHeaders });
  const inboxJson = (await inboxAfter.json()) as { threads: Array<{ order_code: string; unread: number }> };
  const thread = inboxJson.threads.find((t) => t.order_code === orderCode);
  assert.equal(thread?.unread, 0, 'pesan pesanan harus ikut terbaca saat chat dibuka');
});
