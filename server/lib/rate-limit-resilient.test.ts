/**
 * Penjaga: rute berlimiter tidak boleh 500 ketika tabel `rate_limit_hits` belum ada.
 *
 * KEGAGALAN PRODUKSI YANG SUDAH TERJADI (2026-12-15, deploy `bdd82b8`):
 *
 *   GET  /api/inbox            -> 500
 *   POST /api/customers/lookup -> 500
 *   POST /api/admin/login      -> 400 (normal)
 *
 * Polanya tepat: hanya rute dengan `skipSuccessfulRequests: true`
 * (`customerLookupLimiter`, `orderLookupLimiter`) yang gagal.
 *
 * Penyebabnya, dua hal yang bertemu:
 *  1. `ensureNeonSchema()` membuat `rate_limit_hits` DI DALAM `if (!hasOrders)`.
 *     Database produksi sudah punya `orders`, jadi tabel itu TIDAK PERNAH dibuat
 *     di sana. Migrasi 0007 ada, tetapi tidak dijalankan otomatis.
 *  2. `getPgSql()` hanya memeriksa `DATABASE_URL` ada, lalu mengembalikan
 *     koneksi. Store Postgres dipilih, `increment` melempar galat "relation
 *     does not exist", dan `express-rate-limit` meneruskan galat itu ke Express
 *     -> 500. Itu sebabnya rute tanpa `skipSuccessfulRequests` tampak normal:
 *     pada respons non-2xx `decrement` dipanggil dan galatnya ditelan.
 *
 * Tes ini memakai koneksi tiruan, jadi tidak butuh Postgres sungguhan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createResilientSharedStore,
  INCREMENT_SQL,
  RATE_LIMIT_DDL,
  isMissingTableError,
} from './rate-limit-store';

const GALAT_TABEL_HILANG = Object.assign(
  new Error('relation "rate_limit_hits" does not exist'),
  { code: '42P01' },
);

/**
 * Koneksi tiruan yang meniru Postgres sungguhan: galat hanya muncul saat
 * pernyataan benar-benar dijalankan, bukan saat koneksi dibuat. Inilah yang
 * membuat bug ini tidak tertangkap tes lama.
 */
function fakeSql(options: { ddlWorks?: boolean; incrementWorks?: boolean } = {}) {
  const ddlWorks = options.ddlWorks ?? true;
  const incrementWorks = options.incrementWorks ?? true;
  const calls: string[] = [];
  return {
    calls,
    async query(text: string): Promise<any[]> {
      calls.push(text.replace(/\s+/g, ' ').trim().slice(0, 40));
      if (/^create (table|index)/i.test(text)) {
        if (!ddlWorks) throw new Error('permission denied for schema public');
        return [];
      }
      if (text.includes('insert into rate_limit_hits')) {
        if (!incrementWorks) throw GALAT_TABEL_HILANG;
        return [{ hits: 1, reset_at: new Date(Date.now() + 60_000) }];
      }
      return [];
    },
  };
}

test('tabel dibuat sendiri sebelum hitungan pertama', async () => {
  /*
   * Ini inti perbaikannya. Store lama langsung `insert` tanpa memastikan tabel
   * ada; store ini menjalankan DDL dulu.
   */
  const sql = fakeSql({ incrementWorks: true });
  const store = createResilientSharedStore(sql);

  await store.increment('kunci');

  const ddlDijalankan = sql.calls.filter((c) => /^create (table|index)/i.test(c));
  assert.equal(ddlDijalankan.length, RATE_LIMIT_DDL.length, 'semua DDL harus dijalankan');
  assert.ok(
    sql.calls.findIndex((c) => /^create table/i.test(c)) <
      sql.calls.findIndex((c) => /^insert into rate_limit_hits/i.test(c)),
    'DDL harus SEBELUM insert',
  );
});

test('kegagalan produksi direproduksi: tabel hilang tidak lagi melempar', async () => {
  /*
   * Tanpa perbaikan ini, `increment` melempar dan Express membalas 500.
   * Sekarang ia jatuh ke MemoryStore dan tetap memberi hitungan.
   */
  const sql = fakeSql({ ddlWorks: true, incrementWorks: false });
  const store = createResilientSharedStore(sql);

  const info = await store.increment('kunci');
  assert.equal(info.totalHits, 1, 'limiter harus tetap menghitung, bukan melempar');
});

test('DDL gagal (tanpa izin) tetap tidak mematikan rute', async () => {
  const sql = fakeSql({ ddlWorks: false, incrementWorks: false });
  const store = createResilientSharedStore(sql);

  const info = await store.increment('kunci');
  assert.equal(info.totalHits, 1);
  // Cadangan tetap berfungsi berurutan.
  assert.equal((await store.increment('kunci')).totalHits, 2);
});

test('DDL hanya dijalankan sekali untuk banyak permintaan', async () => {
  const sql = fakeSql({ incrementWorks: true });
  const store = createResilientSharedStore(sql);

  await Promise.all([store.increment('a'), store.increment('b'), store.increment('c')]);
  await store.increment('d');

  const jumlahDdl = sql.calls.filter((c) => /^create (table|index)/i.test(c)).length;
  assert.equal(jumlahDdl, RATE_LIMIT_DDL.length, 'DDL tidak boleh diulang tiap permintaan');
});

test('tanpa database, limiter tetap berfungsi (MemoryStore)', async () => {
  const store = createResilientSharedStore(null);
  const info = await store.increment('kunci');
  assert.equal(info.totalHits, 1);
  assert.equal((await store.increment('kunci')).totalHits, 2, 'MemoryStore harus menghitung berurutan');
});

test('galat yang BUKAN tabel-hilang tetap dilempar', async () => {
  /*
   * Jangan menelan semua galat: galat lain (mis. koneksi putus) harus tetap
   * terlihat, bukan diam-diam menjadi hitungan memori.
   */
  const sql = {
    async query(text: string): Promise<any[]> {
      if (/^create/i.test(text)) return [];
      throw new Error('connection terminated unexpectedly');
    },
  };
  const store = createResilientSharedStore(sql);
  await assert.rejects(async () => {
    await store.increment('kunci');
  }, /connection terminated/);
});

test('isMissingTableError mengenali kode 42P01 dan pesan teks', () => {
  assert.equal(isMissingTableError(GALAT_TABEL_HILANG), true);
  assert.equal(isMissingTableError({ message: 'relation "x" does not exist' }), true);
  assert.equal(isMissingTableError(new Error('connection terminated')), false);
  assert.equal(isMissingTableError(null), false);
  assert.equal(isMissingTableError('bukan galat'), false);
});

test('INCREMENT_SQL adalah pernyataan yang benar-benar dikirim', async () => {
  /*
   * Pengingat: tes yang menyalin SQL sendiri akan lulus walau SQL produksi
   * rusak (pelajaran mutasi M25). Di sini SQL diambil dari konstanta ekspor.
   */
  const sql = fakeSql({ incrementWorks: true });
  const store = createResilientSharedStore(sql);
  await store.increment('kunci');

  const dipakai = sql.calls.some((c) => c.startsWith(INCREMENT_SQL.slice(0, 30)));
  assert.ok(dipakai, 'store harus mengirim INCREMENT_SQL, bukan pernyataan lain');
});
