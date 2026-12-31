import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_FILTERS,
  CHAT_THEMES,
  buildChatExport,
  chatExportFilename,
  chatLabelColorMeta,
  chatPrefsScope,
  conversationFilterCounts,
  conversationMediaPreview,
  conversationPreview,
  conversationSenderPrefix,
  conversationTimeLabel,
  dayKey,
  dayLabel,
  dedupeEchoMessages,
  displayConversationName,
  draftsStorageKey,
  extractLinkPreview,
  fileFormatBadge,
  fileKindLabel,
  filterAndSortConversations,
  findUnreadDivider,
  flattenPreview,
  formatChatExportTime,
  formatFileSize,
  formatMediaCountSummary,
  formatReplyQuote,
  groupMessagesByDay,
  groupTimelineAlbums,
  highlightSegments,
  initials,
  isConversationMuted,
  isConversationUnread,
  isConversationUnreplied,
  isSoundStickerAttachment,
  isStickerAttachment,
  isViewOnceAttachment,
  loadChatDrafts,
  loadChatNotes,
  loadChatThemes,
  loadPinnedConversationIds,
  matchesConversationSearch,
  mergeMessages,
  messageClock,
  messageMatchesQuery,
  parseForwardedMarker,
  parseReplyQuote,
  parseViewOnceMarker,
  parseWaFormatting,
  parseWaText,
  phoneSearchVariants,
  pinsStorageKey,
  resolveChatTheme,
  resolveMessageReceipt,
  formatPresenceStatus,
  sanitizeQuoteAuthor,
  saveChatDrafts,
  saveChatNotes,
  saveChatThemes,
  savePinnedConversationIds,
  senderNameColorClass,
  stripWaFormatting,
  summarizeTrailingMedia,
  syncStatusLabel,
  togglePinnedId,
  waCountryHint,
  withChatDraft,
  type ChatDraftMap,
  type StorageLike,
} from './chat-inbox';
import type { ChatConversation, ChatMessage } from './types';

function conv(overrides: Partial<ChatConversation> = {}): ChatConversation {
  return {
    id: 'c1',
    customer_wa: '6283853257768',
    customer_name: 'Pelanggan WA',
    subject: '',
    status: 'open',
    last_message_at: '2026-12-30T03:00:00.000Z',
    created_at: '2026-12-29T03:00:00.000Z',
    updated_at: '2026-12-30T03:00:00.000Z',
    unread_count: 0,
    last_message: 'Halo',
    last_sender: 'customer',
    ...overrides,
  };
}

function msg(id: string, createdAt: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    conversation_id: 'c1',
    sender: 'customer',
    sender_name: 'Pelanggan WA',
    body: `Pesan ${id}`,
    client_message_id: null,
    created_at: createdAt,
    attachment: null,
    ...overrides,
  };
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function localIso(day: number, hour: number, minute = 0): string {
  return new Date(2026, 11, day, hour, minute, 0).toISOString();
}

test('pencarian percakapan mencocokkan nomor WA dalam format 0, +62, 62, dan 8', () => {
  const item = conv();
  for (const query of ['0838-5325-7768', '083853257768', '+62 838-5325-7768', '6283853257768', '8385325', 'pelanggan wa']) {
    assert.equal(matchesConversationSearch(item, query), true, `query ${query} harus cocok`);
  }
  assert.equal(matchesConversationSearch(item, 'nomor lain'), false);
  assert.equal(matchesConversationSearch(item, '   '), true);
  assert.equal(matchesConversationSearch(conv({ subject: 'Spanduk reuni' }), 'reuni'), true);
  assert.deepEqual(phoneSearchVariants('abc'), []);
  const variants = phoneSearchVariants('0812');
  assert.ok(variants.includes('62812'));
  assert.ok(variants.includes('0812'));
});

test('saringan dan pengurutan: sematan lebih dulu, lalu aktivitas terbaru', () => {
  const list = [
    conv({ id: 'lama', last_message_at: '2026-12-29T01:00:00.000Z' }),
    conv({ id: 'baru', last_message_at: '2026-12-30T05:00:00.000Z', unread_count: 2 }),
    conv({ id: 'ditutup', last_message_at: '2026-12-30T04:00:00.000Z', status: 'closed', unread_count: 1 }),
    conv({ id: 'aktif', last_message_at: '2026-12-30T03:00:00.000Z' }),
  ];
  const original = list.map((item) => item.id);
  assert.deepEqual(
    filterAndSortConversations(list, { pinnedIds: ['lama'] }).map((item) => item.id),
    ['lama', 'baru', 'ditutup', 'aktif'],
  );
  assert.deepEqual(
    filterAndSortConversations(list, { filter: 'unread' }).map((item) => item.id),
    ['baru', 'ditutup'],
  );
  assert.deepEqual(
    filterAndSortConversations(list, { filter: 'open' }).map((item) => item.id),
    ['baru', 'aktif', 'lama'],
  );
  assert.deepEqual(
    filterAndSortConversations(list, { filter: 'closed' }).map((item) => item.id),
    ['ditutup'],
  );
  assert.deepEqual(
    filterAndSortConversations(list, { query: '8385325', pinnedIds: new Set(['aktif']) }).map((item) => item.id),
    ['aktif', 'baru', 'ditutup', 'lama'],
  );
  assert.deepEqual(list.map((item) => item.id), original, 'masukan tidak boleh dimutasi');
  assert.deepEqual(conversationFilterCounts(list), {
    all: 4,
    unread: 2,
    unreplied: 4,
    favorite: 0,
    open: 3,
    closed: 1,
    archived: 0,
  });
  assert.deepEqual(CHAT_FILTERS.map((item) => item.key), [
    'all',
    'unread',
    'unreplied',
    'favorite',
    'open',
    'closed',
    'archived',
  ]);

  const extended = [
    conv({ id: 'sudah-balas', last_sender: 'studio', unread_count: 0 }),
    conv({ id: 'belum-balas', last_sender: 'customer', unread_count: 0 }),
    conv({ id: 'manual-unread', last_sender: 'studio', unread_count: 0, manual_unread: true }),
    conv({ id: 'favorit', last_sender: 'studio', favorite: true }),
    conv({ id: 'arsip', last_sender: 'customer', archived: true, unread_count: 3 }),
  ];
  assert.equal(isConversationUnread(extended[2]), true);
  assert.equal(isConversationUnreplied(extended[1]), true);
  assert.equal(isConversationUnreplied(extended[0]), false);
  assert.equal(isConversationMuted(conv({ muted_until: new Date(Date.now() + 60_000).toISOString() })), true);
  assert.equal(isConversationMuted(conv({ muted_until: new Date(Date.now() - 60_000).toISOString() })), false);
  assert.deepEqual(
    filterAndSortConversations(extended, { filter: 'unreplied' }).map((c) => c.id),
    ['belum-balas'],
  );
  assert.deepEqual(
    filterAndSortConversations(extended, { filter: 'favorite' }).map((c) => c.id),
    ['favorit'],
  );
  assert.deepEqual(
    filterAndSortConversations(extended, { filter: 'archived' }).map((c) => c.id),
    ['arsip'],
  );
});

test('nama tampilan, inisial, dan pratinjau pesan', () => {
  assert.equal(displayConversationName(conv(), 'admin'), '+62 838-5325-7768');
  assert.equal(displayConversationName(conv({ customer_name: 'Budi Santoso' }), 'admin'), 'Budi Santoso');
  assert.equal(displayConversationName(conv({ wa_name: 'Rina Print' }), 'admin'), 'Rina Print');
  assert.equal(displayConversationName(conv({ customer_name: '  ' }), 'admin'), '+62 838-5325-7768');
  assert.equal(displayConversationName(conv(), 'customer'), 'Tim in.torma');
  assert.equal(resolveMessageReceipt(msg('m1', '2026-12-30T03:00:00.000Z'), null, true), 'pending');
  assert.equal(resolveMessageReceipt(msg('m1', '2026-12-30T03:00:00.000Z'), null, false), 'sent');
  assert.equal(resolveMessageReceipt(msg('m1', '2026-12-30T03:00:00.000Z', { client_message_id: 'wa-ABC123' }), null, false), 'delivered');
  assert.equal(resolveMessageReceipt(msg('m1', '2026-12-30T03:00:00.000Z'), '2026-12-30T03:05:00.000Z', false), 'read');
  const now = new Date('2026-12-30T07:00:00.000Z').getTime();
  assert.equal(formatPresenceStatus({ presence_state: 'composing', presence_updated_at: '2026-12-30T06:59:55.000Z' }, now).label, 'mengetik…');
  assert.equal(formatPresenceStatus({ presence_state: 'available', presence_updated_at: '2026-12-30T06:59:10.000Z' }, now).label, 'online');

  const deduped = dedupeEchoMessages([
    msg('dash-uuid', '2026-12-30T07:11:00.000Z', {
      sender: 'studio',
      body: 'abid nak k rmh ny mlm klk',
      client_message_id: '550e8400-e29b-41d4-a716-446655440000',
    }),
    msg('wa-echo', '2026-12-30T07:11:02.000Z', {
      sender: 'studio',
      body: 'abid nak k rmh ny mlm klk',
      client_message_id: 'wa-3EB0ECHO1234',
    }),
    msg('wa-twin-1', '2026-12-30T07:12:00.000Z', {
      sender: 'studio',
      body: 'ok',
      client_message_id: 'wa-3EB0OK1',
    }),
    msg('wa-twin-2', '2026-12-30T07:12:05.000Z', {
      sender: 'studio',
      body: 'ok',
      client_message_id: 'wa-3EB0OK2',
    }),
  ]);
  assert.deepEqual(
    deduped.map((m) => m.id),
    ['wa-echo', 'wa-twin-1', 'wa-twin-2'],
  );
  assert.match(formatPresenceStatus({ last_seen_at: '2026-12-30T06:00:00.000Z' }, now).label, /^terakhir dilihat hari ini pukul /);
  assert.equal(initials('Pelanggan WA'), 'PW');
  assert.equal(initials('+62 838-5325-7768'), '68');
  assert.equal(initials('  '), 'IN');
  assert.equal(initials('studio'), 'S');
  assert.equal(conversationPreview(conv({ last_message: 'Halo   semua\napa kabar' })), 'Halo semua apa kabar');
  assert.equal(conversationPreview(conv({ last_message: '' })), 'Belum ada pesan');
  const quoted = formatReplyQuote({ author: 'Studio', text: 'Harga sudah dikirim' }, 'Terima kasih');
  assert.equal(conversationPreview(conv({ last_message: quoted })), 'Terima kasih');
  assert.equal(flattenPreview('a'.repeat(30), 10).length, 10);
  assert.equal(flattenPreview('a'.repeat(30), 10).endsWith('…'), true);
});

test('label hari memakai waktu lokal dan tahun hanya bila berbeda', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0);
  assert.equal(dayKey(localIso(30, 9)), '2026-12-30');
  assert.equal(dayKey('bukan-tanggal'), '');
  assert.equal(dayLabel(localIso(30, 9), now), 'Hari ini');
  assert.equal(dayLabel(localIso(29, 23), now), 'Kemarin');
  const older = dayLabel(new Date(2025, 4, 17, 9, 0, 0).toISOString(), now);
  assert.match(older, /17/);
  assert.match(older, /2025/);
  const sameYear = dayLabel(new Date(2026, 4, 17, 9, 0, 0).toISOString(), now);
  assert.match(sameYear, /17/);
  assert.doesNotMatch(sameYear, /2026/);
  assert.equal(dayLabel('rusak', now), '');
});

test('pengelompokan hari dan gelembung berurutan per pengirim (maks 5 menit)', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0);
  const messages = [
    msg('m1', localIso(29, 22, 0)),
    msg('m2', localIso(30, 9, 0)),
    msg('m3', localIso(30, 9, 3)),
    msg('m4', localIso(30, 9, 4), { sender: 'studio', sender_name: 'Studio in.torma' }),
    msg('m5', localIso(30, 9, 20)),
    msg('m6', localIso(30, 9, 21)),
    msg('m7', localIso(30, 9, 30)),
  ];
  const groups = groupMessagesByDay(messages, now);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].label, 'Kemarin');
  assert.equal(groups[1].label, 'Hari ini');
  const items = groups[1].items;
  assert.deepEqual(items.map((item) => item.message.id), ['m2', 'm3', 'm4', 'm5', 'm6', 'm7']);
  assert.equal(items[0].firstInGroup, true);
  assert.equal(items[0].lastInGroup, false);
  assert.equal(items[1].firstInGroup, false);
  assert.equal(items[1].lastInGroup, true);
  assert.equal(items[2].firstInGroup, true, 'pengirim berbeda memulai grup baru');
  assert.equal(items[3].firstInGroup, true, 'pengirim berbeda memulai grup baru');
  assert.equal(items[3].lastInGroup, false, 'm5 masih satu grup dengan m6');
  assert.equal(items[4].firstInGroup, false, 'jeda 1 menit pengirim sama masih satu grup');
  assert.equal(items[4].lastInGroup, true);
  assert.equal(items[5].firstInGroup, true, 'jeda 9 menit pengirim sama memulai grup baru (> 5 menit)');
  assert.equal(items[5].lastInGroup, true);
});

test('pemisah belum dibaca menunjuk pesan lawan bicara pertama yang belum terbaca', () => {
  const messages = [
    msg('own-1', '2026-12-30T01:00:00.000Z', { sender: 'studio', sender_name: 'Studio' }),
    msg('cust-1', '2026-12-30T01:01:00.000Z'),
    msg('ord-1', '2026-12-30T01:02:00.000Z', { client_message_id: 'ord-INT-1' }),
    msg('cust-2', '2026-12-30T01:03:00.000Z'),
    msg('own-2', '2026-12-30T01:04:00.000Z', { sender: 'studio', sender_name: 'Studio' }),
    msg('cust-3', '2026-12-30T01:05:00.000Z'),
  ];
  assert.deepEqual(findUnreadDivider(messages, 2, 'studio'), {
    firstUnreadId: 'cust-2',
    count: 2,
  });
  assert.deepEqual(findUnreadDivider(messages, 9, 'studio'), {
    firstUnreadId: 'cust-1',
    count: 9,
  });
  assert.equal(findUnreadDivider(messages, 0, 'studio'), null);
  assert.equal(findUnreadDivider(messages, -3, 'studio'), null);
  assert.equal(
    findUnreadDivider(messages.slice(0, 0), 1, 'studio'),
    null,
    'jendela kosong tidak boleh menampilkan pemisah',
  );
  assert.equal(
    findUnreadDivider(messages.slice(0, 1), 1, 'studio'),
    null,
    'hanya pesan sendiri tidak boleh menampilkan pemisah',
  );
  assert.deepEqual(
    findUnreadDivider(
      [
        msg('cust-a', '2026-12-30T02:00:00.000Z'),
        msg('studio-a', '2026-12-30T02:01:00.000Z', { sender: 'studio' }),
        msg('studio-b', '2026-12-30T02:02:00.000Z', { sender: 'studio' }),
      ],
      1,
      'customer',
    ),
    { firstUnreadId: 'studio-b', count: 1 },
  );
  assert.deepEqual(
    findUnreadDivider([...messages].reverse(), 2, 'studio'),
    { firstUnreadId: 'cust-2', count: 2 },
    'urutan masukan tidak memengaruhi batas',
  );
});

test('mergeMessages idempoten dan mengganti placeholder lokal dengan pesan server', () => {
  const a = msg('msg-1', '2026-12-30T01:00:00.000Z');
  const b = msg('msg-2', '2026-12-30T02:00:00.000Z');
  const merged = mergeMessages([b], [a, b]);
  assert.deepEqual(merged.map((item) => item.id), ['msg-1', 'msg-2']);
  const optimistic = msg('local-abc', '2026-12-30T03:00:00.000Z', {
    client_message_id: 'abc',
    body: 'Halo',
  });
  const confirmed = msg('msg-9', '2026-12-30T03:00:00.000Z', {
    client_message_id: 'abc',
    body: 'Halo',
  });
  const replaced = mergeMessages([optimistic], [confirmed]);
  assert.deepEqual(replaced.map((item) => item.id), ['msg-9']);
  assert.equal(mergeMessages(replaced, [confirmed]).length, 1);
});

test('kutipan balasan: format, sanitasi, batas potongan, dan parsing', () => {
  const quote = { author: '  Studio:\n in.torma ', text: 'Halo   kak\napa kabar?' };
  assert.equal(sanitizeQuoteAuthor(quote.author), 'Studio in.torma');
  assert.equal(sanitizeQuoteAuthor(' ::: ', 'Pengguna'), 'Pengguna');
  assert.equal(formatReplyQuote(quote, 'Baik, terima kasih'), '> Studio in.torma: Halo kak apa kabar?\n\nBaik, terima kasih');
  const parsed = parseReplyQuote(formatReplyQuote(quote, 'Baik, terima kasih'));
  assert.deepEqual(parsed, {
    author: 'Studio in.torma',
    text: 'Halo kak apa kabar?',
    body: 'Baik, terima kasih',
  });
  const long = formatReplyQuote({ author: 'A', text: 'x'.repeat(300) }, 'balasan');
  assert.ok(long.split('\n')[0].length <= '> A: '.length + 140);
  assert.ok(long.includes('…'));
  assert.equal(parseReplyQuote('pesan biasa'), null);
  assert.equal(parseReplyQuote('> tanpa titik dua'), null);
  const quoteOnly = parseReplyQuote(formatReplyQuote({ author: 'A', text: 'teks' }, ''));
  assert.equal(quoteOnly?.body, '');
  const multiline = parseReplyQuote(formatReplyQuote({ author: 'A', text: 'teks' }, 'baris 1\nbaris 2'));
  assert.equal(multiline?.body, 'baris 1\nbaris 2');
  assert.equal(formatReplyQuote({ author: 'A', text: '' }, 'isi'), '> A: Lampiran\n\nisi');
});

test('format ukuran, jenis berkas, dan jam pesan', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB');
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(fileKindLabel('image/png'), 'Gambar');
  assert.equal(fileKindLabel('application/pdf'), 'Dokumen');
  assert.equal(fileKindLabel('text/plain'), 'Dokumen');
  assert.equal(fileKindLabel('application/zip'), 'Berkas');
  assert.match(messageClock('2026-12-30T03:24:00.000Z'), /^\d{2}:\d{2}$/);
  assert.equal(messageClock('rusak'), '');
  assert.equal(messageClock(null), '');
});

test('pencarian dalam percakapan dan penyorotan teks', () => {
  const message = msg('m1', '2026-12-30T01:00:00.000Z', {
    body: 'Halo Kak, file sudah siap',
    attachment: { code: 'up1', name: 'brief-final.pdf', mime: 'application/pdf', size: 10 },
  });
  assert.equal(messageMatchesQuery(message, 'FILE'), true);
  assert.equal(messageMatchesQuery(message, 'brief-final'), true);
  assert.equal(messageMatchesQuery(message, 'pelanggan'), true);
  assert.equal(messageMatchesQuery(message, 'tidak ada'), false);
  assert.equal(messageMatchesQuery(message, '  '), true);
  const segments = highlightSegments('Halo halo HALO', 'halo');
  assert.equal(segments.filter((segment) => segment.match).length, 3);
  assert.equal(segments.map((segment) => segment.text).join(''), 'Halo halo HALO');
  assert.deepEqual(highlightSegments('tanpa', 'zzz'), [{ text: 'tanpa', match: false }]);
  assert.deepEqual(highlightSegments('teks', '  '), [{ text: 'teks', match: false }]);
  assert.deepEqual(highlightSegments('', 'x'), []);
});

test('sematan & draf tersimpan per lingkup dengan aman terhadap storage rusak', () => {
  assert.equal(chatPrefsScope('admin'), 'admin');
  assert.equal(chatPrefsScope('customer', '0838-5325-7768'), 'customer-6283853257768');
  assert.equal(chatPrefsScope('customer', ''), 'customer-tamu');
  assert.match(pinsStorageKey('admin'), /pins:admin$/);
  assert.match(draftsStorageKey('admin'), /drafts:admin$/);

  const storage = memoryStorage();
  savePinnedConversationIds(storage, 'admin', ['c2', 'c1', 'c2', '  ']);
  assert.deepEqual(loadPinnedConversationIds(storage, 'admin'), ['c2', 'c1']);
  assert.deepEqual(loadPinnedConversationIds(storage, 'customer-628'), []);
  assert.deepEqual(togglePinnedId(['c1'], 'c2'), ['c1', 'c2']);
  assert.deepEqual(togglePinnedId(['c1', 'c2'], 'c1'), ['c2']);
  savePinnedConversationIds(storage, 'admin', []);
  assert.equal(storage.data.has(pinsStorageKey('admin')), false);

  const broken: StorageLike = {
    getItem: () => '{bukan json',
    setItem: () => {
      throw new Error('penuh');
    },
    removeItem: () => {
      throw new Error('penuh');
    },
  };
  assert.deepEqual(loadPinnedConversationIds(broken, 'admin'), []);
  assert.deepEqual(loadChatDrafts(broken, 'admin'), {});
  assert.equal(savePinnedConversationIds(broken, 'admin', ['c1']), false);
  assert.equal(saveChatDrafts(broken, 'admin', { c1: { body: 'x', updatedAt: 1 } }), false);

  let drafts: ChatDraftMap = {};
  drafts = withChatDraft(drafts, 'c1', 'Halo', 1000);
  drafts = withChatDraft(drafts, 'c2', 'Draft kedua', 2000);
  assert.equal(drafts.c1.body, 'Halo');
  drafts = withChatDraft(drafts, 'c1', '   ', 3000);
  assert.equal('c1' in drafts, false, 'draf kosong dihapus');
  saveChatDrafts(storage, 'admin', drafts);
  const loaded = loadChatDrafts(storage, 'admin');
  assert.equal(loaded.c2?.body, 'Draft kedua');
  saveChatDrafts(storage, 'admin', {});
  assert.equal(storage.data.has(draftsStorageKey('admin')), false);

  let many: ChatDraftMap = {};
  for (let i = 0; i < 105; i++) many = withChatDraft(many, `c${i}`, `isi ${i}`, 1000 + i);
  assert.equal(Object.keys(many).length, 100);
  assert.equal('c0' in many, false, 'draf tertua dipangkas');
  assert.equal('c104' in many, true);

  storage.data.set(draftsStorageKey('admin'), JSON.stringify({ c1: { body: '', updatedAt: 1 }, c2: { body: 'ok', updatedAt: 2 }, c3: { body: 5 } }));
  assert.deepEqual(Object.keys(loadChatDrafts(storage, 'admin')), ['c2']);
});

test('label status sinkronisasi jujur terhadap kegagalan dan waktu', () => {
  assert.equal(syncStatusLabel(null, 1000), 'Menyinkronkan…');
  assert.equal(syncStatusLabel(1000, 1000), 'Tersinkron');
  assert.equal(syncStatusLabel(1000, 12_000), 'Tersinkron 11 dtk lalu');
  assert.equal(syncStatusLabel(1000, 121_000), 'Tersinkron 2 mnt lalu');
  assert.equal(syncStatusLabel(1000, 1000 + 60 * 60_000), 'Tersinkron lama');
  assert.equal(syncStatusLabel(1000, 2000, true), 'Koneksi tersendat · mencoba lagi');
});

test('deteksi stiker dan stiker suara WhatsApp memisahkan WebP stiker dari foto biasa', () => {
  assert.equal(
    isStickerAttachment({ code: 'wamedia-abc', name: 'stiker-wa.webp', mime: 'image/webp' }),
    true,
  );
  assert.equal(
    isStickerAttachment({ code: 'wamedia-abc', name: 'IMG_1234.webp', mime: 'image/webp' }),
    true,
  );
  assert.equal(
    isStickerAttachment({ code: 'u-upload-1', name: 'banner.webp', mime: 'image/webp' }),
    false,
  );
  assert.equal(
    isStickerAttachment({ code: 'wamedia-abc', name: 'gambar-wa.jpg', mime: 'image/jpeg' }),
    false,
  );
  assert.equal(
    isSoundStickerAttachment({ name: 'stiker-suara-wa.webp' }),
    true,
  );
  assert.equal(
    isSoundStickerAttachment({ name: 'stiker-wa.webp', is_sound_sticker: true }),
    true,
  );
  assert.equal(
    isSoundStickerAttachment({ name: 'stiker-wa.webp' }),
    false,
  );
  assert.equal(fileKindLabel('video/mp4'), 'Video');
  assert.equal(fileKindLabel('audio/ogg'), 'Audio');
});

test('format teks WhatsApp: tebal, miring, coret, mono, bersarang, dan penanda tanpa pasangan', () => {
  const mixed = parseWaText('Halo *Abid* dan _Toko_ ~tutup~');
  assert.deepEqual(
    mixed.map((s) => [s.text, s.bold, s.italic, s.strike, s.mono]),
    [
      ['Halo ', false, false, false, false],
      ['Abid', true, false, false, false],
      [' dan ', false, false, false, false],
      ['Toko', false, true, false, false],
      [' ', false, false, false, false],
      ['tutup', false, false, true, false],
    ],
  );

  const nested = parseWaText('*_campur_*');
  assert.equal(nested.length, 1);
  assert.equal(nested[0].text, 'campur');
  assert.equal(nested[0].bold, true);
  assert.equal(nested[0].italic, true);

  const mono = parseWaText('```kode *bukan tebal*\nbaris```');
  assert.equal(mono.length, 1);
  assert.equal(mono[0].text, 'kode *bukan tebal*\nbaris');
  assert.equal(mono[0].mono, true);
  assert.equal(mono[0].bold, false);

  const unclosed = parseWaText('*tebal');
  assert.equal(unclosed.length, 1);
  assert.equal(unclosed[0].text, '*tebal');
  assert.equal(unclosed[0].bold, false);

  const literal = parseWaText('2 * 3 * 4 dan snake_case_name');
  assert.equal(literal.length, 1);
  assert.equal(literal[0].text, '2 * 3 * 4 dan snake_case_name');
  assert.equal(literal[0].italic, false);

  assert.equal(stripWaFormatting('*Halo* _kak_ ~ok~'), 'Halo kak ok');
  assert.equal(parseWaFormatting('').length, 0);
  assert.equal(
    conversationPreview(conv({ last_message: '*Halo* _semua_ ```kode```' })),
    'Halo semua kode',
  );
});

test('format teks WhatsApp: tautan aman http/https, tanda baca akhir, dan tidak di dalam mono', () => {
  const plain = parseWaText('Buka https://in-torma.vercel.app/lacak/INT-1, ya');
  const link = plain.find((s) => s.href);
  assert.ok(link);
  assert.equal(link.text, 'https://in-torma.vercel.app/lacak/INT-1');
  assert.equal(link.href, 'https://in-torma.vercel.app/lacak/INT-1');
  assert.equal(stripWaFormatting('Buka https://in-torma.vercel.app/lacak/INT-1, ya'), 'Buka https://in-torma.vercel.app/lacak/INT-1, ya');

  const www = parseWaText('Kunjungi www.intorma.id.');
  const wwwLink = www.find((s) => s.href);
  assert.equal(wwwLink?.text, 'www.intorma.id');
  assert.equal(wwwLink?.href, 'https://www.intorma.id');

  const paren = parseWaText('(https://contoh.id/a_(b))');
  assert.equal(paren.find((s) => s.href)?.href, 'https://contoh.id/a_(b)');

  const boldUrl = parseWaText('*https://contoh.id*');
  assert.equal(boldUrl[0].bold, true);
  assert.equal(boldUrl[0].href, 'https://contoh.id');

  const dangerous = parseWaText('javascript:alert(1) data:text/html,x');
  assert.equal(dangerous.some((s) => s.href), false);

  const inMono = parseWaText('```https://contoh.id```');
  assert.equal(inMono.length, 1);
  assert.equal(inMono[0].mono, true);
  assert.equal(inMono[0].href, undefined);
});

test('ekspor obrolan: stempel waktu lokal dan nama berkas aman', () => {
  const local = new Date(2026, 11, 30, 20, 15, 5);
  assert.equal(formatChatExportTime(local), '30/12/2026 20.15.05');
  assert.equal(formatChatExportTime(local.toISOString()), '30/12/2026 20.15.05');
  assert.equal(formatChatExportTime('bukan-tanggal'), '');

  assert.equal(
    chatExportFilename(
      conv({
        wa_name: 'Toko Maju / Jaya',
        customer_name: 'Toko Maju',
        customer_wa: '+62 812-3456-7890',
      }),
      'admin',
      new Date(2026, 11, 30),
    ),
    'obrolan-intorma-toko-maju-jaya-6281234567890-2026-12-30.txt',
  );
  assert.equal(
    chatExportFilename(
      conv({ customer_name: 'Pelanggan WA', wa_name: undefined, customer_wa: '0812-3456-7890' }),
      'customer',
      new Date(2026, 0, 2),
    ),
    'obrolan-intorma-tim-in-torma-6281234567890-2026-01-02.txt',
  );
  assert.doesNotMatch(
    chatExportFilename(
      conv({ wa_name: '../..\\jahat:*?"<>|', customer_wa: '6281234567890' }),
      'admin',
      new Date(2026, 0, 2),
    ),
    /[\\/:*?"<>|]/,
  );
});

test('ekspor obrolan: urutan, lampiran, pesan dihapus, dan catatan pemotongan', () => {
  const conversation = conv({
    wa_name: 'Toko Maju',
    customer_name: 'Toko Maju',
    customer_wa: '6281234567890',
  });
  const attachment = (code: string, name: string, mime: string, size: number) => ({
    code,
    name,
    mime,
    size,
  });
  const messages = [
    msg('m2', localIso(30, 20, 16), {
      sender: 'studio',
      sender_name: 'Studio in.torma',
      body: 'Balasan *tebal*\nbaris dua',
    }),
    msg('m1', localIso(30, 20, 15), {
      sender_name: 'Toko Maju',
      body: 'Halo kak',
    }),
    msg('m3', localIso(30, 20, 17), {
      sender_name: 'Toko Maju',
      body: 'rahasia',
      deleted_at: localIso(30, 20, 17),
    }),
    msg('m4', localIso(30, 20, 18), {
      sender_name: 'Toko Maju',
      body: '',
      attachment: attachment('a1', 'faktur.pdf', 'application/pdf', 2048),
    }),
    msg('m5', localIso(30, 20, 19), {
      sender: 'studio',
      sender_name: 'Studio in.torma',
      body: 'Kirim desain',
      attachment: attachment('a2', 'desain.png', 'image/png', 1536),
    }),
    msg('m6', localIso(30, 20, 20), {
      sender_name: '',
      body: '',
    }),
  ];
  const exported = buildChatExport({
    conversation,
    messages,
    mode: 'admin',
    exportedAt: new Date(2026, 11, 30, 21, 0, 5),
    truncated: true,
  });
  assert.equal(
    exported,
    [
      'Ekspor obrolan in.torma',
      'Dengan: Toko Maju (+62 812-3456-7890)',
      'Tanggal ekspor: 30/12/2026 21.00.05',
      'Jumlah pesan: 6',
      'Catatan: masih ada pesan lebih lama yang tidak ikut diekspor.',
      '---',
      '[30/12/2026 20.15.00] Toko Maju: Halo kak',
      '[30/12/2026 20.16.00] Studio in.torma: Balasan *tebal*\nbaris dua',
      '[30/12/2026 20.17.00] Toko Maju: Pesan ini telah dihapus',
      '[30/12/2026 20.18.00] Toko Maju: [Lampiran: faktur.pdf (application/pdf, 2.0 KB)]',
      '[30/12/2026 20.19.00] Studio in.torma: Kirim desain\n[Lampiran: desain.png (image/png, 1.5 KB)]',
      '[30/12/2026 20.20.00] Pelanggan: (kosong)',
    ].join('\n'),
  );
  assert.doesNotMatch(exported, /rahasia/, 'isi pesan terhapus tidak boleh ikut terekspor');

  const customerView = buildChatExport({
    conversation,
    messages: [msg('m1', localIso(30, 20, 15), { sender: 'studio', sender_name: '', body: 'Halo' })],
    mode: 'customer',
    exportedAt: new Date(2026, 11, 30, 21, 0, 5),
  });
  assert.match(customerView, /^Dengan: Tim in\.torma$/m);
  assert.match(customerView, /^Jumlah pesan: 1$/m);
  assert.match(customerView, /\[30\/12\/2026 20\.15\.00\] Studio in\.torma: Halo$/m);
  assert.doesNotMatch(customerView, /Catatan: masih ada pesan/);
  assert.doesNotMatch(customerView, /\+62/);

  const empty = buildChatExport({
    conversation,
    messages: [],
    mode: 'admin',
    exportedAt: new Date(2026, 11, 30, 21, 0, 5),
  });
  assert.match(empty, /^Jumlah pesan: 0$/m);
  assert.match(empty, /\nBelum ada pesan\.$/);
});

test('extractLinkPreview menghasilkan kartu tautan aman dan menolak host privat/non-http', () => {
  const gh = extractLinkPreview('Cek repo https://github.com/BEEYOGS/intorma.');
  assert.ok(gh);
  assert.equal(gh.url, 'https://github.com/BEEYOGS/intorma');
  assert.equal(gh.hostname, 'github.com');
  assert.equal(gh.title, 'GitHub — BEEYOGS/intorma');
  assert.equal(gh.badge, 'GH');

  const track = extractLinkPreview('Pantau order di https://in-torma.vercel.app/lacak/INT-001)');
  assert.ok(track);
  assert.equal(track.url, 'https://in-torma.vercel.app/lacak/INT-001');
  assert.match(track.title, /Lacak Pesanan in\.torma/);

  const drive = extractLinkPreview('File desain: https://drive.google.com/file/d/abc123/view');
  assert.ok(drive);
  assert.equal(drive.badge, 'GD');

  const generic = extractLinkPreview('Info https://example.com/panduan/cetak?a=1');
  assert.ok(generic);
  assert.equal(generic.hostname, 'example.com');

  assert.equal(extractLinkPreview('javascript:alert(1)'), null);
  assert.equal(extractLinkPreview('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(extractLinkPreview('http://localhost:3000/admin'), null);
  assert.equal(extractLinkPreview('http://127.0.0.1/secret'), null);
  assert.equal(extractLinkPreview('http://192.168.1.1/router'), null);
  assert.equal(extractLinkPreview('Tidak ada tautan di sini.'), null);
});

test('preview media album, waktu baris, prefiks staf, dan warna label ala WA Web', () => {
  const now = new Date(2026, 11, 31, 10, 0, 0);
  assert.equal(conversationTimeLabel(new Date(2026, 11, 31, 9, 27, 0).toISOString(), now), '09:27');
  assert.equal(conversationTimeLabel(new Date(2026, 11, 30, 18, 0, 0).toISOString(), now), 'Kemarin');
  assert.equal(conversationTimeLabel(new Date(2026, 11, 21, 12, 0, 0).toISOString(), now), '21/12/2026');

  assert.deepEqual(
    conversationMediaPreview({ last_message: '[Gambar WhatsApp]' }),
    { kind: 'photo', text: 'Foto' },
  );
  assert.deepEqual(
    conversationMediaPreview({
      last_message: '[Video WhatsApp]',
      recent_media_photos: 24,
      recent_media_videos: 1,
    }),
    { kind: 'album', text: '24 foto, 1 video' },
  );
  assert.deepEqual(
    conversationMediaPreview({ last_message: 'Lampiran: bukti.jpg' }),
    { kind: 'photo', text: 'Foto' },
  );
  assert.equal(formatMediaCountSummary(24, 1), '24 foto, 1 video');

  assert.equal(
    conversationSenderPrefix(
      { last_sender: 'studio', last_sender_name: 'Studio in.torma', last_message: 'ok' },
      'admin',
    ),
    'Anda: ',
  );
  assert.equal(
    conversationSenderPrefix(
      { last_sender: 'studio', last_sender_name: 'teknik graphia adm', last_message: 'ok' },
      'admin',
    ),
    'teknik graphia adm: ',
  );
  assert.equal(
    conversationSenderPrefix(
      { last_sender: 'customer', last_sender_name: 'Raka', last_message: 'halo' },
      'admin',
    ),
    '',
  );

  const trailing = summarizeTrailingMedia([
    msg('m0', localIso(31, 9, 0), { attachment: null }),
    msg('m1', localIso(31, 9, 1), {
      attachment: { code: 'a', name: '1.jpg', mime: 'image/jpeg', size: 10 },
    }),
    msg('m2', localIso(31, 9, 2), {
      attachment: { code: 'b', name: '2.png', mime: 'image/png', size: 10 },
    }),
    msg('m3', localIso(31, 9, 3), {
      attachment: { code: 'c', name: '3.mp4', mime: 'video/mp4', size: 10 },
    }),
  ]);
  assert.deepEqual(trailing, { photos: 2, videos: 1 });

  assert.ok(chatLabelColorMeta('Desain').dot.includes('#a855f7'));
  assert.ok(chatLabelColorMeta('bayu').dot.length > 0);
});

test('tema obrolan dan catatan pelanggan tersimpan aman per scope', () => {
  const storage = memoryStorage();
  assert.ok(CHAT_THEMES.length >= 5);
  assert.equal(resolveChatTheme('plum').label, 'Ungu WA');
  assert.equal(resolveChatTheme('tidak-ada').id, 'obsidian');

  saveChatThemes(storage, 'admin', { c1: 'plum', c2: 'emerald' });
  assert.deepEqual(loadChatThemes(storage, 'admin'), { c1: 'plum', c2: 'emerald' });
  assert.deepEqual(loadChatThemes(storage, 'customer'), {});

  saveChatNotes(storage, 'admin', { c1: 'Minta bahan flexi 440gr, kirim sebelum Jumat.' });
  assert.equal(
    loadChatNotes(storage, 'admin').c1,
    'Minta bahan flexi 440gr, kirim sebelum Jumat.',
  );
  assert.deepEqual(loadChatNotes(storage, 'customer'), {});
});

test('groupTimelineAlbums menggabungkan >=4 foto/video beruntun dan menghormati pemisah belum dibaca', () => {
  const mk = (id: string, minute: number, mime = 'image/jpeg', body = '', sender: 'customer' | 'studio' = 'customer') =>
    msg(id, localIso(31, 9, minute), {
      sender,
      body,
      attachment: mime
        ? { code: `c-${id}`, name: `${id}.jpg`, mime, size: 1000, url: `/api/upload/${id}` }
        : null,
    });
  const grouped = groupMessagesByDay([
    mk('m1', 10),
    mk('m2', 10),
    mk('m3', 10),
    mk('m4', 11),
    mk('m5', 11),
    mk('m6', 12, '', 'Ini ya kak'),
  ]);
  const entries = groupTimelineAlbums(grouped[0].items);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].kind, 'album');
  if (entries[0].kind === 'album') {
    assert.equal(entries[0].items.length, 5);
  }
  assert.equal(entries[1].kind, 'single');

  const splitEntries = groupTimelineAlbums(grouped[0].items, { breakBeforeId: 'm4' });
  assert.ok(splitEntries.every((e) => e.kind === 'single'));

  assert.equal(waCountryHint('6282173706658'), 'Nomor Indonesia');
  assert.equal(waCountryHint('6591234567'), 'Nomor Singapura');
  assert.equal(waCountryHint('447700900123'), 'Nomor internasional');
});

test('parseViewOnceMarker, isViewOnceAttachment, dan conversationMediaPreview mengenali media sekali lihat', () => {
  assert.deepEqual(parseViewOnceMarker('[Foto sekali lihat]'), {
    kind: 'image',
    label: 'Foto sekali lihat',
    caption: '',
  });
  assert.deepEqual(parseViewOnceMarker('[Video sekali lihat]\nCek dulu'), {
    kind: 'video',
    label: 'Video sekali lihat',
    caption: 'Cek dulu',
  });
  assert.deepEqual(
    parseViewOnceMarker('Ini caption', { name: 'sekali-lihat-gambar-wa.jpg', mime: 'image/jpeg' }),
    { kind: 'image', label: 'Foto sekali lihat', caption: 'Ini caption' },
  );
  assert.equal(isViewOnceAttachment({ name: 'sekali-lihat-gambar-wa.jpg' }), true);
  assert.equal(isViewOnceAttachment({ name: 'gambar-wa.jpg' }), false);
  assert.deepEqual(conversationMediaPreview({ last_message: '[Foto sekali lihat]' }), {
    kind: 'view_once',
    text: 'Foto sekali lihat',
  });
  assert.deepEqual(conversationMediaPreview({ last_message: '[Pesan suara sekali lihat]\nhalo' }), {
    kind: 'view_once',
    text: 'Pesan suara sekali lihat',
  });
});

test('fileFormatBadge, senderNameColorClass, dan link nomor telepon dalam pesan bekerja akurat', () => {
  assert.equal(fileFormatBadge('DTF MOCHI.cdr.zip', 'application/zip').ext, 'ZIP');
  assert.equal(fileFormatBadge('desain-banner.cdr', 'application/octet-stream').ext, 'CDR');
  assert.equal(fileFormatBadge('poster.psd', 'application/octet-stream').ext, 'PSD');
  assert.equal(fileFormatBadge('spk.pdf', 'application/pdf').ext, 'PDF');
  assert.equal(fileFormatBadge('tanpa-ekstensi', 'application/pdf').ext, 'PDF');
  assert.match(senderNameColorClass('teknik graphia adm'), /^text-\[#\w+\]$/);

  const phoneSegs = parseWaText('Hubungi +62 838-7873-3180 atau 081234567890 ya');
  const phoneLinks = phoneSegs.filter((s) => s.href?.startsWith('https://wa.me/'));
  assert.equal(phoneLinks.length, 2);
  assert.equal(phoneLinks[0]?.href, 'https://wa.me/6283878733180');
  assert.equal(phoneLinks[1]?.href, 'https://wa.me/6281234567890');

  const monoPhone = parseWaText('```+62 838-7873-3180```');
  assert.equal(monoPhone.length, 1);
  assert.equal(monoPhone[0]?.href, undefined);

  assert.deepEqual(parseForwardedMarker('[Diteruskan]\nDTF MOCHI.cdr'), {
    forwarded: true,
    body: 'DTF MOCHI.cdr',
  });
  assert.deepEqual(parseForwardedMarker('Pesan biasa'), {
    forwarded: false,
    body: 'Pesan biasa',
  });
  assert.deepEqual(conversationMediaPreview({ last_message: '[Diteruskan]\n[Gambar WhatsApp]' }), {
    kind: 'photo',
    text: 'Foto',
  });
});
