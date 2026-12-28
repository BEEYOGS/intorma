/**
 * Uji jalur SQL asli `storeRepo` untuk jurnal follow-up pelanggan (PGlite).
 *
 * Di produksi (Neon) semua operasi lewat jalur SQL; cadangan JSON lokal
 * mengembalikan objek apa adanya sehingga bug kolom/urutan bisa lolos. Tes ini
 * memastikan insert, baca ulang, filter nomor, dan validasi bekerja di SQL.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { setStoreSqlForTests, storeRepo, type PgCompatSql } from './store';

const migrationPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'db',
  'migrations',
  '0019-customer-followups.sql',
);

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

test('createCustomerFollowUp menyimpan dan membaca ulang lewat SQL dengan WA ternormalisasi', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(readFileSync(migrationPath, 'utf8'));
    setStoreSqlForTests(pgliteAdapter(db));

    const first = await storeRepo.createCustomerFollowUp({
      customerWa: '0812-0000-0011',
      outcome: 'tidak_terjawab',
      note: '  coba lagi besok  ',
      nextFollowUpAt: '2026-07-02T08:30:00+07:00',
      createdBy: 'admin1',
    });
    assert.equal(first.customer_wa, '6281200000011');
    assert.equal(first.outcome, 'tidak_terjawab');
    assert.equal(first.note, 'coba lagi besok');
    assert.equal(first.next_follow_up_at, '2026-07-02T01:30:00.000Z');
    assert.equal(first.created_by, 'admin1');
    assert.ok(first.id.startsWith('cfu-'));

    const second = await storeRepo.createCustomerFollowUp({
      customerWa: '6281200000022',
      outcome: 'minat',
      note: '',
      nextFollowUpAt: null,
      createdBy: 'admin2',
    });
    const third = await storeRepo.createCustomerFollowUp({
      customerWa: '6281200000011',
      outcome: 'terhubung',
      note: 'sudah bicara',
      nextFollowUpAt: null,
      createdBy: 'admin1',
    });

    // Atur cap waktu deterministik agar urutan terbaru-dulu dapat diuji.
    await db.query('update customer_follow_ups set created_at = $1 where id = $2', [
      '2026-06-01T00:00:00Z',
      first.id,
    ]);
    await db.query('update customer_follow_ups set created_at = $1 where id = $2', [
      '2026-06-02T00:00:00Z',
      second.id,
    ]);
    await db.query('update customer_follow_ups set created_at = $1 where id = $2', [
      '2026-06-03T00:00:00Z',
      third.id,
    ]);

    const forCustomer = await storeRepo.getCustomerFollowUps({ customerWa: '081200000011' });
    assert.deepEqual(
      forCustomer.map((row) => row.id),
      [third.id, first.id],
      'filter nomor harus menormalkan 08... ke 62... dan mengurutkan terbaru dulu',
    );
    assert.equal(forCustomer[1]?.next_follow_up_at, '2026-07-02T01:30:00.000Z');
    assert.equal(forCustomer[0]?.next_follow_up_at, null);

    const all = await storeRepo.getCustomerFollowUps();
    assert.deepEqual(
      all.map((row) => row.id),
      [third.id, second.id, first.id],
    );

    const limited = await storeRepo.getCustomerFollowUps({ limit: 2 });
    assert.equal(limited.length, 2);
    assert.deepEqual(
      (await storeRepo.getCustomerFollowUps({ customerWa: 'bukan-nomor' })),
      [],
    );

    await assert.rejects(
      storeRepo.createCustomerFollowUp({
        customerWa: '6281200000011',
        outcome: 'spam' as never,
        note: '',
        nextFollowUpAt: null,
      }),
      /tidak valid/i,
    );
    await assert.rejects(
      storeRepo.createCustomerFollowUp({
        customerWa: '123',
        outcome: 'minat',
        note: '',
        nextFollowUpAt: null,
      }),
      /tidak valid/i,
    );
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
