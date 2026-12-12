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

test('pengirim berbeda boleh memakai client_message_id yang sama', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    await db.query(
      "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','customer','6281234567890','halo','dup')",
    );
    // Admin dengan id klien sama tidak boleh bentrok dengan pelanggan.
    await db.query(
      "insert into chat_messages (conversation_id, sender_role, sender_key, body, client_message_id) values ('conv-1','studio','','hai','dup')",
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

    for (const table of ['conversation_members', 'chat_messages']) {
      const { rows } = await db.query<{ n: number }>(`select count(*)::int n from ${table}`);
      assert.equal(rows[0].n, 0, `${table} harus ikut terhapus (cascade)`);
    }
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

test('rollback 0002 menghapus tabel chat saja', async () => {
  const db = await migratedDb();
  try {
    await seedConversation(db);
    await db.exec(readFileSync(path.join(dir, '0002-chat.down.sql'), 'utf8'));

    const { rows } = await db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema='public' and table_name like 'chat%' or table_schema='public' and table_name like 'conversation%'",
    );
    assert.equal(rows.length, 0, 'tabel chat harus hilang');

    // Tabel lama tidak boleh tersentuh.
    const { rows: orders } = await db.query<{ n: number }>(
      "select count(*)::int n from information_schema.tables where table_schema='public' and table_name='orders'",
    );
    assert.equal(orders[0].n, 1, 'rollback chat tidak boleh menghapus pesanan');
  } finally {
    await db.close();
  }
});
