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

test('GoWA parser: kontak, pesan, placeholder nama, dan token proxy avatar', async () => {
  const {
    cleanWaDisplayName,
    isPlaceholderCustomerName,
    parseGowaContactsResponse,
    parseGowaMessagesResponse,
    verifyWaAvatarAccessToken,
    waAvatarAccessToken,
  } = await import('../gateways/whatsapp');

  assert.equal(isPlaceholderCustomerName('Pelanggan WA'), true);
  assert.equal(isPlaceholderCustomerName('+62 838-5325-7768'), true);
  assert.equal(isPlaceholderCustomerName('6283853257768@s.whatsapp.net'), true);
  assert.equal(isPlaceholderCustomerName('Budi Santoso'), false);
  assert.equal(cleanWaDisplayName('Pelanggan WA'), '');
  assert.equal(cleanWaDisplayName('  Dewi   Cetak  '), 'Dewi Cetak');

  const contacts = parseGowaContactsResponse({
    results: {
      data: [
        { jid: '6283853257768@s.whatsapp.net', full_name: 'Raka Desain', push_name: 'Raka' },
        { jid: '628111222333@s.whatsapp.net', push_name: 'Toko Makmur' },
        { jid: '120363001@g.us', name: 'Grup Harus Diskip' },
      ],
    },
  });
  assert.equal(contacts.length, 2);
  assert.equal(contacts[0]?.displayName, 'Raka Desain');
  assert.equal(contacts[1]?.displayName, 'Toko Makmur');

  const parsedMsgs = parseGowaMessagesResponse({
    results: {
      data: [
        {
          id: 'MSG_1',
          chat_jid: '6283853257768@s.whatsapp.net',
          sender_display_name: 'Raka Desain',
          content: '',
          media_type: 'image',
          filename: 'logo.png',
          timestamp: '2026-12-30T05:00:00Z',
          is_from_me: false,
        },
      ],
      pagination: { total: 1 },
    },
  });
  assert.equal(parsedMsgs.messages.length, 1);
  assert.equal(parsedMsgs.messages[0]?.content, '[Gambar WhatsApp: logo.png]');

  const tok = waAvatarAccessToken('0838-5325-7768');
  assert.equal(verifyWaAvatarAccessToken('6283853257768', tok), true);
  assert.equal(verifyWaAvatarAccessToken('628111222333', tok), false);
});

test('webhook is_from_me tidak menimpa nama asli dengan placeholder dan kontak bisa di-rename/dibuka tanpa pesanan', async () => {
  const sendWebhook = async (payloadObj: Record<string, unknown>) => {
    const raw = JSON.stringify(payloadObj);
    const sig = `sha256=${crypto.createHmac('sha256', 'gowa-hmac-test-secret').update(raw).digest('hex')}`;
    const r = await fetch(`${baseUrl}/api/wa/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
      body: raw,
    });
    assert.equal(r.status, 200);
  };

  await sendWebhook({
    event: 'message',
    payload: {
      id: 'GOWA_NAME_1',
      chat_id: '6283853257768@s.whatsapp.net',
      from: '6283853257768@s.whatsapp.net',
      push_name: 'Abid Samantha',
      is_from_me: false,
      body: 'Pesan masuk pertama',
    },
  });
  // Balasan keluar dari HP tanpa from_name tidak boleh menimpa "Abid Samantha"
  await sendWebhook({
    event: 'message',
    payload: {
      id: 'GOWA_NAME_2',
      chat_id: '6283853257768@s.whatsapp.net',
      from: '628999999999@s.whatsapp.net',
      is_from_me: true,
      body: 'Siap kak!',
    },
  });

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wa-webhook-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const listRes = await fetch(`${baseUrl}/api/chat/conversations`, { headers });
  const listData = (await listRes.json()) as {
    conversations: Array<{ id: string; customer_wa: string; customer_name: string }>;
  };
  const conv = listData.conversations.find((c) => c.customer_wa === '6283853257768');
  assert.ok(conv);
  assert.equal(conv.customer_name, 'Abid Samantha');

  // Rename kontak via PATCH /api/chat/conversations/:id
  const renamedRes = await fetch(`${baseUrl}/api/chat/conversations/${conv.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ customerName: 'Abid (VIP)' }),
  });
  assert.equal(renamedRes.status, 200);
  const renamedData = (await renamedRes.json()) as { conversation: { customer_name: string } };
  assert.equal(renamedData.conversation.customer_name, 'Abid (VIP)');

  // Kontak WA ikut tersimpan di /api/chat/wa/contacts
  const contactsRes = await fetch(`${baseUrl}/api/chat/wa/contacts`, { headers });
  assert.equal(contactsRes.status, 200);
  const contactsData = (await contactsRes.json()) as {
    contacts: Array<{ wa: string; display_name: string }>;
  };
  assert.equal(
    contactsData.contacts.find((c) => c.wa === '6283853257768')?.display_name,
    'Abid (VIP)',
  );

  // Admin dapat membuka chat baru ke nomor WA yang belum memiliki pesanan
  const openRes = await fetch(`${baseUrl}/api/chat/conversations`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ customerWa: '085512345678' }),
  });
  assert.equal(openRes.status, 201);
});

test('modul WebAssembly hasil kompilasi Blood (intorma_core.wasm) memuat dan menegakkan proteksi nama WA', async () => {
  const { bloodWaNameUpdateCode } = await import('../lib/blood-wasm');
  const upgrade = await bloodWaNameUpdateCode(true, false);
  const keepReal = await bloodWaNameUpdateCode(false, true);
  const replace = await bloodWaNameUpdateCode(false, false);
  assert.equal(upgrade.engine, 'blood-wasm');
  assert.equal(upgrade.code, 1);
  assert.equal(keepReal.code, 0);
  assert.equal(replace.code, 2);
});

test('bloodWaReceiptCode (wasm) setara resolveMessageReceipt di seluruh kombinasi status', async () => {
  const { bloodWaReceiptCode } = await import('../lib/blood-wasm');
  const { resolveMessageReceipt } = await import('../../src/lib/chat-inbox');
  const expectedCode = { pending: 0, sent: 1, delivered: 2, read: 3 } as const;
  const statuses = ['', 'sent', 'delivered', 'read'] as const;
  const created = '2026-12-30T10:00:00.000Z';
  const peerRead = '2026-12-30T10:05:00.000Z';
  for (const pending of [false, true]) {
    for (const receipt of statuses) {
      for (const hasWaId of [false, true]) {
        for (const createdLePeerRead of [false, true]) {
          const resolved = resolveMessageReceipt(
            {
              id: pending ? 'local-1' : 'm1',
              client_message_id: hasWaId ? 'wa-3EB0ABC' : 'local-id',
              created_at: created,
              receipt_status: receipt,
            },
            createdLePeerRead ? peerRead : null,
            pending,
          );
          const ackCode = receipt === 'read' ? 3 : receipt === 'delivered' ? 2 : receipt === 'sent' ? 1 : 0;
          const blood = await bloodWaReceiptCode(ackCode, pending, hasWaId, createdLePeerRead);
          assert.equal(blood.engine, 'blood-wasm');
          assert.equal(
            blood.code,
            expectedCode[resolved],
            `pending=${pending} receipt=${receipt || '-'} hasWaId=${hasWaId} peerRead=${createdLePeerRead}`,
          );
        }
      }
    }
  }
});

test('media WA: token HMAC, MIME resolver, dan ekstraksi gambar/video dengan caption', async () => {
  const {
    defaultFilenameForWaMedia,
    mimeFromWaMediaType,
    verifyWaMediaAccessToken,
    waMediaAccessToken,
  } = await import('../gateways/whatsapp');
  assert.equal(mimeFromWaMediaType('image', 'dpn.jpg'), 'image/jpeg');
  assert.equal(mimeFromWaMediaType('video', ''), 'video/mp4');
  assert.equal(mimeFromWaMediaType('ptt', ''), 'audio/ogg');
  assert.equal(defaultFilenameForWaMedia('image', ''), 'gambar-wa.jpg');
  const tok = waMediaAccessToken('0838-5325-7768', 'MSG_IMG_1');
  assert.equal(verifyWaMediaAccessToken('6283853257768', 'MSG_IMG_1', tok), true);
  assert.equal(verifyWaMediaAccessToken('6283853257768', 'MSG_IMG_2', tok), false);

  const img = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'MSG_IMG_DPN',
      chat_id: '6283853257768@s.whatsapp.net',
      from: '6283853257768@s.whatsapp.net',
      is_from_me: true,
      body: 'Dpn',
      image: true,
      media_info: { mime_type: 'image/jpeg', file_length: 12345 },
    },
  });
  assert.equal(img?.text, 'Dpn');
  assert.equal(img?.media?.kind, 'image');
  assert.equal(img?.media?.mime, 'image/jpeg');
  assert.equal(img?.media?.size, 12345);
});

test('Snap/Status WA: webhook status@broadcast masuk, tracking penonton message.ack, dan hapus', async () => {
  const { waStatusMediaAccessToken, verifyWaStatusMediaAccessToken } = await import(
    '../gateways/whatsapp'
  );
  const stTok = waStatusMediaAccessToken('SNAP_TEST_1');
  assert.equal(verifyWaStatusMediaAccessToken('SNAP_TEST_1', stTok), true);
  assert.equal(verifyWaStatusMediaAccessToken('SNAP_OTHER', stTok), false);

  const sendWebhook = async (payloadObj: Record<string, unknown>) => {
    const raw = JSON.stringify(payloadObj);
    const sig = `sha256=${crypto.createHmac('sha256', 'gowa-hmac-test-secret').update(raw).digest('hex')}`;
    const r = await fetch(`${baseUrl}/api/wa/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
      body: raw,
    });
    assert.equal(r.status, 200);
    return (await r.json()) as Record<string, unknown>;
  };

  const created = await sendWebhook({
    event: 'message',
    payload: {
      id: 'SNAP_TEST_1',
      chat_id: 'status@broadcast',
      from: '6283853257768@s.whatsapp.net',
      push_name: 'Abid Samantha',
      body: 'Halo ini Snap uji coba',
    },
  });
  assert.equal(created.status, true);

  const ack = await sendWebhook({
    event: 'message.ack',
    payload: {
      id: 'SNAP_TEST_1',
      chat_id: 'status@broadcast',
      from: '6285512345678@s.whatsapp.net',
      ack: 3,
    },
  });
  assert.equal(ack.statusAck, true);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wa-webhook-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}` };

  const listRes = await fetch(`${baseUrl}/api/chat/wa/statuses`, { headers });
  assert.equal(listRes.status, 200);
  const data = (await listRes.json()) as {
    statuses: Array<{
      id: string;
      body: string;
      author_wa: string;
      viewers: Array<{ wa: string }>;
    }>;
  };
  const snap = data.statuses.find((s) => s.id === 'SNAP_TEST_1');
  assert.ok(snap);
  assert.equal(snap.body, 'Halo ini Snap uji coba');
  assert.equal(snap.author_wa, '6283853257768');
  assert.equal(snap.viewers.length, 1);
  assert.equal(snap.viewers[0].wa, '6285512345678');

  const delRes = await fetch(`${baseUrl}/api/chat/wa/statuses/SNAP_TEST_1`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(delRes.status, 200);
});

test('Logika unread/belum dibalas & menu obrolan WA (meta, manual unread, is_from_me auto-read)', async () => {
  const sendWebhook = async (payloadObj: Record<string, unknown>) => {
    const raw = JSON.stringify(payloadObj);
    const sig = `sha256=${crypto.createHmac('sha256', 'gowa-hmac-test-secret').update(raw).digest('hex')}`;
    const r = await fetch(`${baseUrl}/api/wa/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
      body: raw,
    });
    assert.equal(r.status, 200);
  };

  await sendWebhook({
    event: 'message',
    payload: {
      id: 'GOWA_LOGIC_1',
      chat_id: '6281234000999@s.whatsapp.net',
      from: '6281234000999@s.whatsapp.net',
      push_name: 'Tes Unread',
      is_from_me: false,
      body: 'Halo kak mau cetak',
    },
  });

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wa-webhook-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const getConv = async () => {
    const r = await fetch(`${baseUrl}/api/chat/conversations`, { headers });
    const d = (await r.json()) as {
      conversations: Array<{
        id: string;
        customer_wa: string;
        unread_count: number;
        last_sender: string | null;
        manual_unread?: boolean;
        archived?: boolean;
        favorite?: boolean;
        list_label?: string;
        assigned_to?: string;
      }>;
    };
    return d.conversations.find((c) => c.customer_wa === '6281234000999');
  };

  let conv = await getConv();
  assert.ok(conv);
  assert.equal(conv.last_sender, 'customer');

  // Tandai belum dibaca manual & metadata lain
  const metaRes = await fetch(`${baseUrl}/api/chat/conversations/${conv.id}/meta`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      manualUnread: true,
      favorite: true,
      archived: false,
      listLabel: 'Order Baru',
      assignedTo: 'Admin CS',
    }),
  });
  assert.equal(metaRes.status, 200);
  conv = await getConv();
  assert.equal(conv?.manual_unread, true);
  assert.equal(conv?.favorite, true);
  assert.equal(conv?.list_label, 'Order Baru');
  assert.equal(conv?.assigned_to, 'Admin CS');

  // Balasan keluar dari HP (is_from_me) otomatis membersihkan unread, manual_unread, dan last_sender jadi studio
  await sendWebhook({
    event: 'message',
    payload: {
      id: 'GOWA_LOGIC_2',
      chat_id: '6281234000999@s.whatsapp.net',
      from: '628999999999@s.whatsapp.net',
      is_from_me: true,
      body: 'Siap kak, silakan kirim desainnya.',
    },
  });
  conv = await getConv();
  assert.equal(conv?.last_sender, 'studio');
  assert.equal(conv?.unread_count, 0);
  assert.equal(conv?.manual_unread, false);

  // Uji clock skew: pesan pelanggan dengan timestamp +5 menit tetap menjadi unread=0 saat dibaca
  await sendWebhook({
    event: 'message',
    payload: {
      id: 'GOWA_LOGIC_FUTURE',
      chat_id: '6281234000999@s.whatsapp.net',
      from: '6281234000999@s.whatsapp.net',
      push_name: 'Tes Unread',
      is_from_me: false,
      timestamp: Math.floor(Date.now() / 1000) + 300,
      body: 'Pesan dari HP jam lebih cepat',
    },
  });
  conv = await getConv();
  assert.ok((conv?.unread_count ?? 0) >= 1);
  const readRes = await fetch(`${baseUrl}/api/chat/conversations/${conv!.id}/read`, {
    method: 'POST',
    headers,
  });
  assert.equal(readRes.status, 200);
  conv = await getConv();
  assert.equal(conv?.unread_count, 0);
  assert.equal(conv?.manual_unread, false);

  // Hapus obrolan uji
  const del = await fetch(`${baseUrl}/api/chat/conversations/${conv!.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(del.status, 200);
});

test('Stiker Suara WA: inspeksi RIFF/WEBP, token audio, dan deteksi webhook', async () => {
  const {
    defaultFilenameForWaMedia,
    inspectWebpStickerBuffer,
    mimeFromWaMediaType,
    verifyWaStickerAudioAccessToken,
    waStickerAudioAccessToken,
  } = await import('../gateways/whatsapp');

  assert.equal(mimeFromWaMediaType('audio_sticker', ''), 'image/webp');
  assert.equal(defaultFilenameForWaMedia('audio_sticker', ''), 'stiker-suara-wa.webp');

  const tok = waStickerAudioAccessToken('MSG_STICKER_1');
  assert.equal(verifyWaStickerAudioAccessToken('MSG_STICKER_1', tok), true);
  assert.equal(verifyWaStickerAudioAccessToken('MSG_STICKER_2', tok), false);

  const buildWebp = (chunks: Array<{ id: string; data: Buffer }>) => {
    const parts: Buffer[] = [];
    for (const c of chunks) {
      const hdr = Buffer.alloc(8);
      hdr.write(c.id, 0, 4, 'ascii');
      hdr.writeUInt32LE(c.data.length, 4);
      parts.push(hdr, c.data);
      if (c.data.length % 2 === 1) parts.push(Buffer.from([0]));
    }
    const body = Buffer.concat(parts);
    const riff = Buffer.alloc(12);
    riff.write('RIFF', 0, 4, 'ascii');
    riff.writeUInt32LE(4 + body.length, 4);
    riff.write('WEBP', 8, 4, 'ascii');
    return Buffer.concat([riff, body]);
  };

  const plainWebp = buildWebp([{ id: 'VP8 ', data: Buffer.from([1, 2, 3, 4]) }]);
  assert.deepEqual(inspectWebpStickerBuffer(plainWebp), {
    isWebp: true,
    isAnimated: false,
    hasExif: false,
    hasAudioMeta: false,
    stickerPackName: '',
    emojis: [],
  });

  const soundWebp = buildWebp([
    { id: 'ANIM', data: Buffer.from([0, 0, 0, 0, 0, 0]) },
    {
      id: 'EXIF',
      data: Buffer.from(
        JSON.stringify({
          'sticker-pack-name': 'Kucing Yapping',
          emojis: ['🐱'],
          'audio-sha256': 'abc123',
        }),
        'utf8',
      ),
    },
  ]);
  const info = inspectWebpStickerBuffer(soundWebp);
  assert.equal(info.isWebp, true);
  assert.equal(info.isAnimated, true);
  assert.equal(info.hasExif, true);
  assert.equal(info.hasAudioMeta, true);
  assert.equal(info.stickerPackName, 'Kucing Yapping');
  assert.deepEqual(info.emojis, ['🐱']);

  const parsed1 = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'SND_STK_1',
      chat_id: '6281234000999@s.whatsapp.net',
      from: '6281234000999@s.whatsapp.net',
      is_from_me: false,
      sticker: true,
      audio: true,
    },
  });
  assert.equal(parsed1?.media?.kind, 'audio_sticker');
  assert.equal(parsed1?.media?.mime, 'image/webp');
  assert.equal(parsed1?.media?.name, 'stiker-suara-wa.webp');
  assert.equal(parsed1?.text, '[Stiker suara WhatsApp]');

  const parsed2 = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'SND_STK_2',
      chat_id: '6281234000999@s.whatsapp.net',
      from: '6281234000999@s.whatsapp.net',
      is_from_me: false,
      raw: { audioStickerMessage: { message: { stickerMessage: {} } } },
    },
  });
  assert.equal(parsed2?.media?.kind, 'audio_sticker');
});

test('parseIncomingWaWebhook dan webhook end-to-end tidak pernah menghilangkan pesan sekali lihat (view-once)', async () => {
  // 1. GoWA v10 flat view_once + path gambar
  const gowaFlat = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'VO_IMG_1',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628123456789@s.whatsapp.net',
      from_name: 'Teman Uji',
      is_from_me: false,
      image: 'statics/media/1752405060-image.jpeg',
      view_once: true,
    },
  });
  assert.equal(gowaFlat?.viewOnce, true);
  assert.equal(gowaFlat?.viewOnceKind, 'image');
  assert.equal(gowaFlat?.text, '[Foto sekali lihat]');
  assert.equal(gowaFlat?.media?.name, 'sekali-lihat-gambar-wa.jpg');

  // 2. GoWA view_once: true TANPA path media (dulu hilang karena body kosong!)
  const gowaNoMedia = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'VO_EMPTY_2',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628123456789@s.whatsapp.net',
      from_name: 'Teman Uji',
      is_from_me: false,
      view_once: true,
      media_type: 'view_once_image',
    },
  });
  assert.equal(gowaNoMedia?.viewOnce, true);
  assert.equal(gowaNoMedia?.text, '[Foto sekali lihat]');
  assert.equal(gowaNoMedia?.media, undefined);

  // 3. Nested ephemeralMessage -> viewOnceMessageV2 -> videoMessage dengan caption
  const nestedVideo = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'VO_VID_3',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628123456789@s.whatsapp.net',
      is_from_me: false,
      message: {
        ephemeralMessage: {
          message: {
            viewOnceMessageV2: {
              message: {
                videoMessage: { caption: 'Cek warna cetakan ya' },
              },
            },
          },
        },
      },
    },
  });
  assert.equal(nestedVideo?.viewOnce, true);
  assert.equal(nestedVideo?.viewOnceKind, 'video');
  assert.equal(nestedVideo?.text, '[Video sekali lihat]\nCek warna cetakan ya');
  assert.equal(nestedVideo?.media?.name, 'sekali-lihat-video-wa.mp4');

  // 4. Meta Cloud API view_once
  const metaVo = parseIncomingWaWebhook({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ profile: { name: 'Teman Meta' } }],
              messages: [
                {
                  id: 'wamid.VO4',
                  from: '628123456789',
                  type: 'image',
                  image: { view_once: true, caption: 'Sekali lihat' },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(metaVo?.viewOnce, true);
  assert.equal(metaVo?.text, '[Foto sekali lihat]\nSekali lihat');

  // 5. GoWA chat history parser juga menangkap view_once tanpa content
  const { parseGowaMessagesResponse } = await import('../gateways/whatsapp');
  const hist = parseGowaMessagesResponse({
    results: {
      data: [
        {
          id: 'HIST_VO_1',
          chat_jid: '628123456789@s.whatsapp.net',
          content: '',
          media_type: 'image',
          view_once: true,
          timestamp: '2026-12-31T06:00:00Z',
          is_from_me: false,
        },
      ],
    },
  });
  assert.equal(hist.messages.length, 1);
  assert.equal(hist.messages[0]?.viewOnce, true);
  assert.equal(hist.messages[0]?.content, '[Foto sekali lihat]');

  // 6. End-to-end POST webhook view-once tanpa path media tetap tersimpan dan tampil di inbox admin
  const raw = JSON.stringify({
    event: 'message',
    payload: {
      id: 'GOWA_VO_E2E_01',
      chat_id: '628777666555@s.whatsapp.net',
      from: '628777666555@s.whatsapp.net',
      from_name: 'Teman Foto',
      is_from_me: false,
      view_once: true,
      image: 'statics/media/vo-sample.jpg',
      caption: 'Bukti cetak',
    },
  });
  const sig = `sha256=${crypto.createHmac('sha256', 'gowa-hmac-test-secret').update(raw).digest('hex')}`;
  const wh = await fetch(`${baseUrl}/api/wa/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': sig },
    body: raw,
  });
  assert.equal(wh.status, 200);
  const whJson = (await wh.json()) as { ok: boolean; saved: boolean };
  assert.equal(whJson.ok, true);
  assert.equal(whJson.saved, true);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'wa-webhook-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const convRes = await fetch(`${baseUrl}/api/chat/conversations`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const convData = (await convRes.json()) as {
    conversations: Array<{ id: string; customer_wa: string; last_message: string }>;
  };
  const conv = convData.conversations.find((c) => c.customer_wa === '628777666555');
  assert.ok(conv, 'percakapan berisi foto sekali lihat harus muncul di inbox');
  assert.match(conv.last_message, /^\[Foto sekali lihat\]/);

  const msgRes = await fetch(`${baseUrl}/api/chat/conversations/${conv.id}/messages`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const msgData = (await msgRes.json()) as {
    messages: Array<{ body: string; attachment: { name: string } | null }>;
  };
  assert.equal(msgData.messages.length, 1);
  assert.equal(msgData.messages[0]?.body, '[Foto sekali lihat]\nBukti cetak');
  assert.equal(msgData.messages[0]?.attachment?.name, 'sekali-lihat-gambar-wa.jpg');
});

test('parseIncomingWaWebhook mengenali pesan diteruskan (forwarded) dari GoWA dan Meta Cloud', async () => {
  const gowaFwd = parseIncomingWaWebhook({
    event: 'message',
    payload: {
      id: 'FWD_1',
      chat_id: '628123456789@s.whatsapp.net',
      from: '628123456789@s.whatsapp.net',
      is_from_me: false,
      body: 'DTF MOCHI.cdr',
      document: 'statics/media/mochi.zip',
      filename: 'DTF MOCHI.cdr.zip',
      context_info: { is_forwarded: true },
    },
  });
  assert.equal(gowaFwd?.forwarded, true);
  assert.equal(gowaFwd?.text, 'DTF MOCHI.cdr');

  const metaFwd = parseIncomingWaWebhook({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                {
                  id: 'wamid.FWD2',
                  from: '628123456789',
                  type: 'text',
                  text: { body: 'Halo' },
                  context: { forwarded: true },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(metaFwd?.forwarded, true);

  const { parseGowaMessagesResponse } = await import('../gateways/whatsapp');
  const histFwd = parseGowaMessagesResponse({
    results: {
      data: [
        {
          id: 'HIST_FWD_1',
          chat_jid: '628123456789@s.whatsapp.net',
          content: 'File cetak',
          timestamp: '2026-12-31T08:00:00Z',
          is_from_me: false,
          is_forwarded: true,
        },
        {
          id: 'HIST_FWD_2',
          chat_jid: '628123456789@s.whatsapp.net',
          content: 'File kedua',
          timestamp: '2026-12-31T08:01:00Z',
          is_from_me: false,
          context_metadata: JSON.stringify({ is_forwarded: true }),
        },
      ],
    },
  });
  assert.equal(histFwd.messages[0]?.forwarded, true);
  assert.equal(histFwd.messages[1]?.forwarded, true);
});
