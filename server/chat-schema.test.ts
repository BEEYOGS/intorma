/**
 * Uji perilaku skema chat (migrasi 0002) pada Postgres sungguhan.
 *
 * "Migrasi jalan" belum cukup: yang menentukan benar atau tidaknya skema
 * adalah apakah ia mencegah pesan ganda, menegakkan keanggotaan, dan
 * membersihkan diri saat percakapan dihapus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');

/** Terapkan seluruh migrasi berurutan, seperti `db-migrate apply`. */
async function migratedDb(): Promise<PGlite> {
  const db = await PGlite.create();
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort()) {
    await db.exec(readFileSync(path.join(dir, name), 'utf8'));
  }
  return db;
}

async function seedConversation(db: PGlite, id = 'conv-1') {
  await db.query("insert into conversations (id, kind, order_code) values ($1, 'direct', 'INT-001')", [id]);
  await db.query(
    "insert into conversation_members (conversation_id, role, member_key, display_name) values ($1,'customer','6281234567890','Budi'), ($1,'studio','','Studio')",
    [id],
  );
}

test('0002 membuat tabel chat dengan kolom yang dipakai aplikasi', async () => {
  const db = await migratedDb();
  try {
    async function columns(table: string) {
      const { rows } = await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = $1",
        [table],
      );
      return rows.map((r) => r.column_name);
    }
    const conv = await columns('conversations');
    for (const col of ['id', 'kind', 'order_code', 'last_message_at', 'archived_at']) {
      assert.ok(conv.includes(col), `conversations.${col}`);
    }
    const members = await columns('conversation_members');
    for (const col of ['conversation_id', 'role', 'member_key', 'last_read_at']) {
      assert.ok(members.includes(col), `conversation_members.${col}`);
    }
    const messages = await columns('chat_messages');
    for (const col of ['id', 'conversation_id', 'sender_role', 'body', 'client_message_id', 'created_at', 'deleted_at']) {
      assert.ok(messages.includes(col), `chat_messages.${col}`);
    }
  } finally {
    await db.close();
  }
});

test('client_message_id mencegah pesan ganda', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    const insert = () =>
      db.query(
        "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','customer','6281234567890','halo','abc-123')",
      );

    await insert();
    // Percobaan kedua dengan id klien yang sama harus ditolak.
    await assert.rejects(insert, /duplicate key|unique/i, 'pesan ganda harus ditolak database');

    const { rows } = await db.query<{ n: number }>('select count(*)::int n from chat_messages');
    assert.equal(rows[0].n, 1);
  } finally {
    await db.close();
  }
});

test('client_message_id unik per percakapan (kunci idempotensi kode)', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    // createChatMessage memakai `on conflict (conversation_id,
    // client_message_id)` — sejak 0006, kunci idempotensi adalah pasangan itu
    // saja (id klien dibuat uuid per pengiriman, jadi tabrakan lintas pengirim
    // bukan kasus nyata; yang dilindungi adalah kirim ulang jaringan putus).
    await db.query(
      "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','customer','6281234567890','halo','abc-123')",
    );
    await assert.rejects(
      () =>
        db.query(
          "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','studio','','hai','abc-123')",
        ),
      /duplicate key|unique/i,
      'id klien sama dalam satu percakapan harus dianggap kirim ulang',
    );

    // Pengirim berbeda tetap boleh memakai id klien BERBEDA.
    await db.query(
      "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','studio','','hai','abc-456')",
    );
    const { rows } = await db.query<{ n: number }>('select count(*)::int n from chat_messages');
    assert.equal(rows[0].n, 2);
  } finally {
    await db.close();
  }
});

test('pesan tanpa client_message_id boleh berulang', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    for (let i = 0; i < 3; i++) {
      await db.query(
        "insert into chat_messages (conversation_id, sender_role, sender_key, body) values ('conv-1','studio','','pesan')",
      );
    }
    const { rows } = await db.query<{ n: number }>('select count(*)::int n from chat_messages');
    assert.equal(rows[0].n, 3, 'indeks unik parsial tidak boleh memblokir pesan biasa');
  } finally {
    await db.close();
  }
});

test('menghapus percakapan membersihkan anggotanya', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    await db.query(
      "insert into chat_messages (conversation_id, sender_role, sender_key, body) values ('conv-1','customer','6281234567890','halo')",
    );
    await db.query("delete from conversations where id = 'conv-1'");

    const { rows } = await db.query<{ n: number }>(
      'select count(*)::int n from conversation_members',
    );
    assert.equal(rows[0].n, 0, 'conversation_members harus ikut terhapus (cascade)');

    // Sejak 0006, FK chat_messages -> conversations sengaja dilepas (id
    // percakapan kini uuid dari chat_conversations). Pada jalur migrasi,
    // pembersihan chat_messages mengikuti chat_conversations, bukan tabel
    // legacy — baris lama tidak ikut terhapus dan itu perilaku yang diniatkan.
    const live = await db.query<{ n: number }>(
      "insert into chat_conversations (id, customer_wa) values ('a1b2c3d4-1111-4222-8333-444455556666', '6281234567890') returning 1 as ok",
    );
    assert.equal(live.rows.length, 1);
    await db.query(
      "insert into chat_conversation_members (conversation_id, member_type, member_ref) values ('a1b2c3d4-1111-4222-8333-444455556666','customer','6281234567890')",
    );
    await db.query(
      "delete from chat_conversations where id = 'a1b2c3d4-1111-4222-8333-444455556666'",
    );
    const members = await db.query<{ n: number }>(
      'select count(*)::int n from chat_conversation_members',
    );
    assert.equal(
      members.rows[0].n,
      0,
      'chat_conversation_members harus ikut terhapus bersama chat_conversations',
    );
  } finally {
    await db.close();
  }
});

test('anggota tidak bisa diduplikasi', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    await assert.rejects(
      () =>
        db.query(
          "insert into conversation_members (conversation_id, role, member_key) values ('conv-1','customer','6281234567890')",
        ),
      /duplicate key|unique/i,
    );
  } finally {
    await db.close();
  }
});

test('rollback 0002 menghapus tabel chat legacy saja', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    await db.exec(readFileSync(path.join(dir, '0002-chat.down.sql'), 'utf8'));

    // Tiga tabel legacy 0002 harus hilang.
    for (const table of ['conversations', 'conversation_members', 'chat_messages']) {
      const { rows } = await db.query<{ n: number }>(
        'select count(*)::int n from information_schema.tables where table_schema=$1 and table_name=$2',
        ['public', table],
      );
      assert.equal(rows[0].n, 0, `${table} (legacy 0002) harus hilang`);
    }

    // Tabel 0006 tetap: rollback penuhnya adalah urusan 0006-chat-attachments.
    for (const table of ['chat_conversations', 'chat_conversation_members']) {
      const { rows } = await db.query<{ n: number }>(
        'select count(*)::int n from information_schema.tables where table_schema=$1 and table_name=$2',
        ['public', table],
      );
      assert.equal(rows[0].n, 1, `${table} milik 0006 dan tidak disentuh 0002 down`);
    }

    // Tabel lama tidak boleh tersentuh.
    const { rows: orders } = await db.query<{ n: number }>(
      "select count(*)::int n from information_schema.tables where table_schema='public' and table_name='orders'",
    );
    assert.equal(orders[0].n, 1, 'rollback chat tidak boleh menghapus pesanan');
  } finally {
    await db.close();
  }
});
