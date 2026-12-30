/**
 * Uji jalur SQL percakapan terhadap Postgres nyata (PGlite).
 *
 * Dua bentuk skema pernah hidup berdampingan di produksi:
 *  - migrasi 0002+0006: `chat_messages.conversation_id` bertipe text,
 *    `chat_conversations.id` bertipe uuid;
 *  - blok runtime `ensureChatSchema()`: keduanya uuid.
 *
 * Bug 500 produksi (2026-12-30) muncul karena satu parameter `$1` dipakai pada
 * kolom text dan kolom uuid sekaligus. Tes ini menjalankan kueri store yang
 * sama terhadap kedua bentuk skema sehingga regresi tipe data langsung gagal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { setStoreSqlForTests, storeRepo, type PgCompatSql } from './store';

const root = process.cwd();

function pgliteAdapter(db: PGlite): PgCompatSql {
  const query = async (text: string, params: unknown[] = []) => {
    const result = await db.query(text, params as unknown[]);
    return result.rows as Record<string, unknown>[];
  };
  return {
    query,
    transaction: async <T>(
      work: (tx: { query: (text: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<T>,
    ) => {
      await db.exec('begin');
      try {
        const value = await work({ query });
        await db.exec('commit');
        return value;
      } catch (error) {
        await db.exec('rollback');
        throw error;
      }
    },
  };
}

async function fromMigrations(): Promise<PGlite> {
  const db = await PGlite.create();
  for (const name of ['0002-chat.sql', '0006-chat-attachments.sql']) {
    await db.exec(readFileSync(path.join(root, 'db', 'migrations', name), 'utf8'));
  }
  return db;
}

/** Jalankan DDL `ensureChatSchema()` persis seperti yang dieksekusi runtime. */
async function fromRuntimeBlock(): Promise<PGlite> {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('async function ensureChatSchema(');
  assert.ok(start >= 0, 'blok ensureChatSchema harus ada di server/store.ts');
  const end = source.indexOf('\nasync function getReadySql(', start);
  const body = source.slice(start, end < 0 ? undefined : end);
  const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)].map((m) =>
    m[1].slice(1, -1),
  );
  assert.ok(statements.length >= 12, `DDL runtime tidak terbaca (${statements.length})`);
  const db = await PGlite.create();
  for (const statement of statements) await db.query(statement);
  return db;
}

async function exerciseChatStore(db: PGlite, label: string): Promise<void> {
  setStoreSqlForTests(pgliteAdapter(db));
  try {
    const conversation = await storeRepo.getOrCreateChatConversation({
      customerWa: '0838-5325-7768',
      customerName: 'Pelanggan WA',
      subject: 'Uji Postgres',
    });
    assert.match(conversation.id, /^[0-9a-f-]{36}$/i, `(${label}) id percakapan harus uuid`);
    assert.equal(conversation.customer_wa, '6283853257768');

    const customerMessage = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'customer',
      senderName: 'Pelanggan WA',
      body: 'Halo, cek pesanan spanduk.',
      clientMessageId: 'pg-client-0001',
      attachment: {
        code: 'uPG0001',
        name: 'brief.pdf',
        mime: 'application/pdf',
        size: 2048,
      },
    });
    assert.equal(customerMessage.created, true);
    assert.equal(customerMessage.message.attachment?.name, 'brief.pdf');

    // Idempotensi: id klien yang sama tidak boleh menghasilkan pesan ganda.
    const duplicate = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'customer',
      senderName: 'Pelanggan WA',
      body: 'Halo, cek pesanan spanduk.',
      clientMessageId: 'pg-client-0001',
    });
    assert.equal(duplicate.created, false, `(${label}) kirim ulang harus idempoten`);
    assert.equal(duplicate.message.id, customerMessage.message.id);

    // Balasan studio membuat pesan masuk bagi pelanggan (unread).
    const studioMessage = await storeRepo.createChatMessage({
      conversationId: conversation.id,
      sender: 'studio',
      senderName: 'Studio in.torma',
      body: 'Siap, sedang kami cek.',
      clientMessageId: 'pg-admin-0001',
    });
    assert.equal(studioMessage.created, true);

    const admin = { role: 'admin' as const, ref: 'studio' };
    const customer = { role: 'customer' as const, ref: '6283853257768' };

    const adminList = await storeRepo.listChatConversations(admin);
    assert.equal(adminList.length, 1, `(${label}) admin melihat percakapan`);
    assert.equal(adminList[0].unread_count, 1, `(${label}) unread admin = 1 pesan pelanggan`);
    assert.equal(adminList[0].last_sender, 'studio');
    assert.match(adminList[0].last_message_at, /^\d{4}-\d{2}-\d{2}T/);

    const customerList = await storeRepo.listChatConversations(customer);
    assert.equal(customerList.length, 1);
    assert.equal(customerList[0].unread_count, 1, `(${label}) unread pelanggan = 1 pesan studio`);

    const summary = await storeRepo.getChatConversationSummary(conversation.id, admin);
    assert.ok(summary, `(${label}) ringkasan percakapan harus ada`);
    assert.equal(summary.unread_count, 1);

    const page = await storeRepo.listChatMessages(conversation.id, admin, { limit: 1 });
    assert.ok(page, `(${label}) halaman pesan harus ada`);
    assert.equal(page.messages.length, 1);
    assert.equal(page.messages[0].body, 'Siap, sedang kami cek.');
    assert.equal(page.has_more, true);
    assert.ok(page.next_cursor, `(${label}) kursor halaman berikutnya harus ada`);

    const older = await storeRepo.listChatMessages(conversation.id, admin, {
      limit: 1,
      beforeId: page.next_cursor,
    });
    assert.equal(older?.messages.length, 1);
    assert.equal(older?.messages[0].id, customerMessage.message.id);
    assert.equal(older?.messages[0].attachment?.code, 'uPG0001');

    const markedAdmin = await storeRepo.markChatConversationRead(conversation.id, admin);
    assert.equal(markedAdmin, 1, `(${label}) tandai baca admin menandai 1 pesan`);
    const unreadAfter = await storeRepo.getChatUnreadCount(conversation.id, admin);
    assert.equal(unreadAfter, 0);
    const adminListAfter = await storeRepo.listChatConversations(admin);
    assert.equal(adminListAfter[0].unread_count, 0);

    const markedCustomer = await storeRepo.markChatConversationRead(conversation.id, customer);
    assert.equal(markedCustomer, 1);
    const customerListAfter = await storeRepo.listChatConversations(customer);
    assert.equal(customerListAfter[0].unread_count, 0);
  } finally {
    setStoreSqlForTests(null);
  }
}

test('chat SQL berjalan di skema migrasi (conversation_id text, id uuid)', async () => {
  const db = await fromMigrations();
  try {
    await exerciseChatStore(db, 'migrasi');
  } finally {
    await db.close();
  }
});

test('chat SQL berjalan di skema runtime (conversation_id uuid, id uuid)', async () => {
  const db = await fromRuntimeBlock();
  try {
    await exerciseChatStore(db, 'runtime');
  } finally {
    await db.close();
  }
});

test('kueri chat membandingkan id lewat ::text agar satu $1 tidak bentrok text vs uuid', () => {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const checks: Array<[string, RegExp]> = [
    ['getChatConversation', /select \* from chat_conversations where id::text = \$1::text/],
    [
      'getChatUnreadCount',
      /from chat_messages m\s+where m\.conversation_id::text = \$1::text[\s\S]{0,520}where conversation_id::text = \$1::text and member_type = \$3[\s\S]{0,180}where id::text = \$1::text/,
    ],
    [
      'getChatConversationSummary',
      /from chat_messages\s+where conversation_id::text = \$1::text order by created_at desc/,
    ],
    [
      'listChatConversations (hitung unread)',
      /where m\.conversation_id::text = c\.id::text/,
    ],
    [
      'listChatConversations (pesan terakhir lateral)',
      /left join lateral \(\s+select body, sender, attachment_code, attachment_name from chat_messages\s+where conversation_id::text = c\.id::text order by created_at desc/,
    ],
    [
      'listChatMessages',
      /from chat_messages\s+where conversation_id::text = \$1::text and \(\$2::bigint is null or id < \$2::bigint\)/,
    ],
  ];
  for (const [name, pattern] of checks) {
    assert.match(source, pattern, `${name} wajib memakai cast ::text pada perbandingan id`);
  }
});
