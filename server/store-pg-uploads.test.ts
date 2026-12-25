/**
 * Uji jalur SQL asli `storeRepo` terhadap Postgres nyata (PGlite/WASM).
 *
 * BUG YANG DIJAGA: `getUploadByCode()` dahulu tidak memilih kolom `owner_wa`
 * pada jalur Postgres. Pemeriksaan kepemilikan lampiran membandingkan
 * `upload.owner_wa` dengan nomor pelanggan, jadi di produksi (Neon) SEMUA
 * lampiran pelanggan ditolak 403 — sementara di cadangan JSON lokal tes
 * lulus karena objek JSON mengembalikan seluruh kolom.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { setStoreSqlForTests, storeRepo, type PgCompatSql } from './store';

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'db',
  'migrations',
);

async function migratedDb(): Promise<PGlite> {
  const db = await PGlite.create();
  for (const name of readdirSync(migrationsDir)
    .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
    .sort()) {
    await db.exec(readFileSync(path.join(migrationsDir, name), 'utf8'));
  }
  return db;
}

function pgliteAdapter(db: PGlite): PgCompatSql {
  const query = async (text: string, params: unknown[] = []) => {
    const result = await db.query(text, params as unknown[]);
    return result.rows as Record<string, unknown>[];
  };
  return {
    query,
    transaction: async <T>(work: (tx: { query: (text: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<T>) => {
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

test('getUploadByCode pada jalur SQL mengembalikan owner_wa untuk cek kepemilikan lampiran', async () => {
  const db = await migratedDb();
  try {
    setStoreSqlForTests(pgliteAdapter(db));

    const saved = await storeRepo.recordUpload({
      code: 'uPGSQL01',
      file_name: 'brief.pdf',
      mime: 'application/pdf',
      size: 1234,
      drive_file_id: 'drive-1',
      drive_web_link: 'https://drive.example/file/1',
      owner_wa: '6281200000021',
      claimable_until: null,
    });
    assert.ok(saved.id > 0, 'insert upload harus menghasilkan id');

    const found = await storeRepo.getUploadByCode('uPGSQL01');
    assert.ok(found, 'berkas harus ditemukan lewat jalur SQL');
    assert.equal(
      found.owner_wa,
      '6281200000021',
      'owner_wa wajib ikut terbaca dari Postgres agar pelanggan bisa melampirkan berkasnya sendiri',
    );
    assert.equal(found.file_name, 'brief.pdf');
    assert.equal(found.mime, 'application/pdf');
    assert.equal(found.size, 1234);
    assert.equal(found.drive_file_id, 'drive-1');
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});

test('pesan pesanan berlampiran tersimpan dan terbaca di jalur SQL', async () => {
  const db = await migratedDb();
  try {
    setStoreSqlForTests(pgliteAdapter(db));
    await db.query(
      `insert into orders (code, name, wa, brief)
       values ('ORD-PG-01', 'Uji SQL', '6281200000021', 'Brief uji')`,
    );

    const created = await storeRepo.createOrderMessage({
      orderCode: 'ORD-PG-01',
      sender: 'customer',
      body: '',
      attachment: { code: 'uPGSQL01', name: 'brief.pdf', mime: 'application/pdf', size: 1234 },
    });
    assert.equal(created.attachment?.code, 'uPGSQL01');
    assert.equal(created.attachment?.size, 1234);

    const messages = await storeRepo.getOrderMessages('ORD-PG-01');
    assert.equal(messages.length, 1);
    assert.equal(messages[0]?.attachment?.name, 'brief.pdf');
    assert.equal(messages[0]?.attachment?.mime, 'application/pdf');
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
