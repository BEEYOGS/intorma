/**
 * Menjaga DDL chat di dua tempat tetap konvergen.
 *
 * Repo ini punya kebiasaan buruk: `db/schema.sql` menyimpang dari
 * `ensureNeonSchema()` di server/store.ts (audit F-1). Skema chat sengaja
 * punya dua salinan — berkas migrasi (sumber yang diuji) dan blok saat start
 * (agar lingkungan baru tidak perlu langkah manual) — jadi penyimpangan harus
 * ditangkap otomatis, bukan ditemukan saat produksi.
 *
 * Sejak 0006, kedua jalur juga harus menyatukan dua bentuk `chat_messages`
 * yang pernah menyimpang (0002 text vs kode uuid). Perbedaan TIPE pada
 * `chat_messages.conversation_id` (text di jalur migrasi, uuid di skema segar
 * runtime) tidak bisa dipulihkan secara aditif dan sengaja dikecualikan;
 * yang dijaga: nama kolom, kolom lampiran, dan indeks yang benar-benar
 * dipakai kueri store.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CHAT_TABLES = [
  'conversations',
  'conversation_members',
  'chat_conversations',
  'chat_conversation_members',
  'chat_messages',
];

interface ColumnRow {
  table_name: string;
  column_name: string;
  data_type: string;
}

async function columnsOf(db: PGlite, table: string): Promise<ColumnRow[]> {
  const { rows } = await db.query<ColumnRow>(
    'select table_name, column_name, data_type from information_schema.columns where table_name = $1 order by column_name',
    [table],
  );
  return rows;
}

async function fromMigrations() {
  const dir = path.join(root, 'db', 'migrations');
  const db = await PGlite.create();
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort()) {
    await db.exec(readFileSync(path.join(dir, name), 'utf8'));
  }
  return db;
}

/**
 * Jalankan blok DDL dari server/store.ts. Blok itu memakai template literal
 * multi-baris, jadi dibaca langsung dari sumbernya agar test ini gagal bila
 * salah satu sisi berubah.
 */
async function fromRuntimeBlock() {
  const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
  const start = source.indexOf('async function ensureChatSchema(');
  assert.ok(start >= 0, 'blok ensureChatSchema harus ada di server/store.ts');
  const end = source.indexOf('\nasync function getReadySql(', start);
  const body = source.slice(start, end < 0 ? undefined : end);

  const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)].map((m) =>
    m[1].slice(1, -1),
  );
  assert.ok(statements.length >= 12, `harus menemukan DDL di blok runtime, ditemukan ${statements.length}`);

  const db = await PGlite.create();
  for (const statement of statements) await db.query(statement);
  return db;
}

test('nama kolom tabel chat identik antara migrasi dan blok runtime', async () => {
  for (const [label, db] of [
    ['migrasi', await fromMigrations()],
    ['runtime', await fromRuntimeBlock()],
  ] as const) {
    try {
      for (const table of CHAT_TABLES) {
        const columns = await columnsOf(db, table);
        assert.ok(columns.length > 0, `(${label}) tabel ${table} harus punya kolom`);
      }
    } finally {
      await db.close();
    }
  }

  const [a, b] = [await fromMigrations(), await fromRuntimeBlock()];
  try {
    for (const table of CHAT_TABLES) {
      const [namesFile, namesCode] = [
        (await columnsOf(a, table)).map((r) => r.column_name).sort().join(','),
        (await columnsOf(b, table)).map((r) => r.column_name).sort().join(','),
      ];
      assert.equal(
        namesCode,
        namesFile,
        `(${table}) kolom blok runtime menyimpang dari migrasi.\nruntime: ${namesCode}\nmigrasi: ${namesFile}`,
      );
    }
  } finally {
    await a.close();
    await b.close();
  }
});

test('kolom lampiran pesan dan tipe tabel percakapan identik', async () => {
  const [a, b] = [await fromMigrations(), await fromRuntimeBlock()];
  try {
    // Lampiran: tipe harus sama persis di kedua jalur.
    for (const db of [a, b]) {
      const columns = await columnsOf(db, 'chat_messages');
      const byName = new Map(columns.map((c) => [c.column_name, c.data_type]));
      assert.equal(byName.get('attachment_code'), 'text');
      assert.equal(byName.get('attachment_name'), 'text');
      assert.equal(byName.get('attachment_mime'), 'text');
      assert.equal(byName.get('attachment_size'), 'bigint');
      assert.equal(byName.get('sender'), 'text');
      assert.equal(byName.get('sender_name'), 'text');
    }

    // Tabel selain chat_messages: tipe juga harus identik.
    for (const table of CHAT_TABLES.filter((t) => t !== 'chat_messages')) {
      const file = (await columnsOf(a, table)).map((r) => `${r.column_name}:${r.data_type}`).sort().join(',');
      const code = (await columnsOf(b, table)).map((r) => `${r.column_name}:${r.data_type}`).sort().join(',');
      assert.equal(code, file, `(${table}) tipe kolom runtime menyimpang dari migrasi`);
    }
  } finally {
    await a.close();
    await b.close();
  }
});

test('indeks yang dipakai kueri chat ada di kedua sisi', async () => {
  for (const [label, db] of [
    ['migrasi', await fromMigrations()],
    ['runtime', await fromRuntimeBlock()],
  ] as const) {
    try {
      const { rows } = await db.query<{ indexname: string }>(
        "select indexname from pg_indexes where tablename = 'chat_messages'",
      );
      const names = rows.map((r) => r.indexname);
      // Indeks idempotensi yang benar-benar dipakai createChatMessage:
      // on conflict (conversation_id, client_message_id).
      assert.ok(names.includes('chat_messages_client_key'), `(${label}) indeks idempotensi wajib ada`);
      assert.ok(names.includes('chat_messages_conversation_created_idx'), `(${label}) indeks paginasi wajib ada`);
      assert.ok(names.includes('chat_messages_unread_idx'), `(${label}) indeks unread wajib ada`);

      const conversations = await db.query<{ indexname: string }>(
        "select indexname from pg_indexes where tablename = 'chat_conversations'",
      );
      assert.ok(
        conversations.rows.some((r) => r.indexname === 'chat_conversations_recent_idx'),
        `(${label}) indeks daftar percakapan wajib ada`,
      );
    } finally {
      await db.close();
    }
  }
});

test('insert bentuk kode baru berhasil di jalur migrasi (konvergensi 0002+0006)', async () => {
  const db = await fromMigrations();
  try {
    const conversation = await db.query<{ id: string }>(
      `insert into chat_conversations (id, customer_wa) values ('c7a3e4c2-1111-4222-8333-444455556666', '6281200000099') returning id`,
    );
    assert.equal(conversation.rows.length, 1);

    await db.query(
      `insert into chat_conversation_members (conversation_id, member_type, member_ref) values ($1, 'customer', $2)`,
      [conversation.rows[0].id, '6281200000099'],
    );

    // Insert persis seperti createChatMessage: tanpa sender_role/sender_key,
    // dengan lampiran, lewat kunci on conflict yang dipakai kode.
    const insert = `insert into chat_messages
        (conversation_id, sender, sender_name, body, client_message_id,
         attachment_code, attachment_name, attachment_mime, attachment_size)
      values ($1, 'customer', 'Pelanggan', '', 'client-0006-a', 'uABC123', 'desain.png', 'image/png', 2048)
      on conflict (conversation_id, client_message_id) where client_message_id is not null do nothing
      returning id, attachment_name`;
    const first = await db.query<{ id: string; attachment_name: string }>(insert, [conversation.rows[0].id]);
    assert.equal(first.rows.length, 1, 'insert pesan lampiran harus berhasil');
    assert.equal(first.rows[0].attachment_name, 'desain.png');

    const replay = await db.query(insert, [conversation.rows[0].id]);
    assert.equal(replay.rows.length, 0, 'kirim ulang id klien sama tidak boleh menggandakan pesan');

    const { rows } = await db.query<{ sender: string; body: string; attachment_code: string | null }>(
      'select sender, body, attachment_code from chat_messages where conversation_id = $1',
      [conversation.rows[0].id],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].sender, 'customer');
    assert.equal(rows[0].attachment_code, 'uABC123');

    // Regresi HTTP 500 di /admin/pesan: jalur migrasi 0002+0006 menyimpan
    // chat_messages.conversation_id sebagai TEXT sementara chat_conversations.id
    // bertipe UUID. Kueri listChatConversations wajib membandingkan ::text = ::text.
    const listed = await db.query<{ id: string; unread_count: number; last_message: string }>(
      `select c.id,
         coalesce((
           select count(*) from chat_messages m
           where m.conversation_id::text = c.id::text
             and m.sender <> $1
             and m.created_at > coalesce((
               select mem.last_read_at from chat_conversation_members mem
               where mem.conversation_id = c.id and mem.member_type = $2 and mem.member_ref = $3
             ), c.created_at)
         ), 0)::int as unread_count,
         coalesce(lm.body, '') as last_message
       from chat_conversations c
       left join lateral (
         select body, sender, attachment_code, attachment_name from chat_messages
         where conversation_id::text = c.id::text order by id desc limit 1
       ) lm on true
       where ($4 = '' or c.customer_wa = $4)
       order by c.last_message_at desc
       limit $5`,
      ['studio', 'studio', 'studio', '', 100],
    );
    assert.equal(listed.rows.length, 1, 'kueri listChatConversations harus lolos pada skema 0002+0006');
  } finally {
    await db.close();
  }
});

test('blok runtime menyembuhkan pemasangan bentuk lama (0002 saja)', async () => {
  // Simulasikan pemasangan lama: HANYA 0002. Lalu jalankan blok runtime —
  // harus konvergen tanpa error dan insert bentuk baru harus berhasil.
  const db = await PGlite.create();
  try {
    const dir = path.join(root, 'db', 'migrations');
    await db.exec(readFileSync(path.join(dir, '0001-baseline-skema.sql'), 'utf8'));
    await db.exec(readFileSync(path.join(dir, '0002-chat.sql'), 'utf8'));

    const source = readFileSync(path.join(root, 'server', 'store.ts'), 'utf8');
    const start = source.indexOf('async function ensureChatSchema(');
    const end = source.indexOf('\nasync function getReadySql(', start);
    const body = source.slice(start, end < 0 ? undefined : end);
    const statements = [...body.matchAll(/sql\.query\(\s*(`[^`]*`|'[^']*')/g)].map((m) =>
      m[1].slice(1, -1),
    );
    for (const statement of statements) await db.query(statement);

    // FK lama sudah tidak menahan id uuid dari chat_conversations.
    await db.query(
      `insert into chat_conversations (id, customer_wa) values ('d7b3e4c2-1111-4222-8333-444455556666', '6281200000088')`,
    );
    const inserted = await db.query(
      `insert into chat_messages
         (conversation_id, sender, sender_name, body, client_message_id)
       values ('d7b3e4c2-1111-4222-8333-444455556666', 'studio', 'Studio', 'Halo', 'client-0006-b')
       returning id`,
    );
    assert.equal(inserted.rows.length, 1, 'insert bentuk baru harus lolos pada pemasangan 0002');

    // Idempoten: menjalankan blok runtime ulang tidak boleh melempar.
    for (const statement of statements) await db.query(statement);
  } finally {
    await db.close();
  }
});
