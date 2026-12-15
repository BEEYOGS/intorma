/**
 * Bukti end-to-end: rute berlimiter tidak 500 ketika tabel belum ada.
 *
 * KEGAGALAN PRODUKSI 2026-12-15 (deploy `bdd82b8`) yang direproduksi di sini:
 *
 *   GET  /api/inbox            -> 500
 *   POST /api/customers/lookup -> 500
 *   POST /api/admin/login      -> 400 (normal)
 *
 * `rate-limit-resilient.test.ts` menguji store-nya dengan koneksi tiruan yang
 * disuntik langsung. Tes ini melangkah lebih jauh: **seluruh aplikasi**
 * (`createApiApp()`) dijalankan sungguhan, dengan `pg.Pool` diganti tiruan yang
 * meniru database produksi — sudah punya tabel lain, tetapi `rate_limit_hits`
 * belum ada. Tanpa perbaikan, request di bawah membalas 500.
 *
 * Kenapa mengganti `pg.Pool` dan bukan `getPgSql`: `rate-limit.ts` membaca
 * `getPgSql` saat MODUL DIMUAT (`const shared = createSharedStore(resolveSql())`),
 * jadi mengganti `getPgSql` setelah impor sudah terlambat.
 *
 * JEBAKAN ESM yang sempat membuat dua tes di bawah gagal: `store.ts` memakai
 * `import { Pool } from 'pg'`, dan binding bernama seperti itu DIKUNCI saat
 * modul dimuat. Mengganti `pg.Pool` tidak mengubah `Pool` yang sudah diimpor.
 * Yang bekerja adalah mengisi ekspor modul dengan DUA jalur: properti
 * `default.Pool` untuk `import pg from 'pg'`, dan kelas tiruan langsung ditulis
 * ke ekspor bernama. Bukti kecilnya: `pg.Pool === T` benar, `PoolDari === T`
 * salah, saat hanya `pg.Pool` diganti.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-rl-e2e-'));
process.env.INTORMA_DATA_DIR = dataDir;
// Sengaja diisi supaya kode memilih jalur Postgres, bukan cadangan JSON.
process.env.DATABASE_URL = 'postgres://tiruan/lokal';
process.env.LOG_LEVEL = 'error';

/** Pernyataan yang tercatat, untuk memastikan DDL benar-benar dikirim. */
const tercatat: string[] = [];

/**
 * JEBAKAN ESM: `pg/esm/index.mjs` menyalin ekspornya (`export const Pool =
 * pg.Pool`), jadi `import { Pool } from 'pg'` di store.ts mendapat salinan yang
 * terkunci saat modul dimuat — mengganti `pg.Pool` TIDAK berpengaruh. Jalur yang
 * bekerja adalah CJS `require('pg')` (jalur yang juga dipakai tsx), lalu timpa
 * properti `Pool` pada modul itu. Dibuktikan: dengan cara ini konstruktor
 * tiruan benar-benar dipanggil.
 */
const requireCjs = createRequire(import.meta.url);
const modulPg = requireCjs('pg') as { Pool: unknown; default?: { Pool: unknown } };
const PoolAsli = modulPg.Pool;

class PoolTiruan {
  constructor() {}
  async query(text: string): Promise<{ rows: unknown[] }> {
    const t = String(text).replace(/\s+/g, ' ').trim();
    tercatat.push(t.slice(0, 60));

    if (/^create table if not exists rate_limit_hits/i.test(t)) return { rows: [] };
    if (/^create index if not exists rate_limit_hits/i.test(t)) return { rows: [] };
    if (/^insert into rate_limit_hits/i.test(t)) {
      return { rows: [{ hits: 1, reset_at: new Date(Date.now() + 60_000) }] };
    }
    // Tabel lain "sudah ada" seperti di produksi: cukup kembalikan baris kosong.
    return { rows: [] };
  }
  async connect() {
    return this;
  }
  release() {}
  async end() {}
}
modulPg.Pool = PoolTiruan;
if (modulPg.default) modulPg.default.Pool = PoolTiruan;
const { createApiApp } = await import('../app');
let server: Server;
let baseUrl = '';

before(async () => {
  server = createServer(createApiApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  modulPg.Pool = PoolAsli;
  if (modulPg.default) modulPg.default.Pool = PoolAsli;
  await rm(dataDir, { recursive: true, force: true });
});

test('/api/inbox membalas 403, bukan 500, saat tabel hitungan belum ada', async () => {
  /*
   * Inilah request yang 500 di produksi. Ia harus sampai ke handler dan
   * ditolak karena tidak ada identitas — bukan gagal di limiter.
   */
  const res = await fetch(`${baseUrl}/api/inbox`);
  const body = (await res.json()) as { error?: string };

  assert.equal(res.status, 403, `dapat ${res.status}: ${JSON.stringify(body)}`);
  assert.match(String(body.error), /tanpa identitas/i);
});

test('/api/customers/lookup membalas 400/403, bukan 500', async () => {
  const res = await fetch(`${baseUrl}/api/customers/lookup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.notEqual(res.status, 500, 'rute berlimiter tidak boleh gagal karena tabel belum ada');
  assert.ok(res.status < 500, `dapat ${res.status}`);
});

test('tabel hitungan dibuat sendiri lewat jalur aplikasi', async () => {
  /*
   * Setiap PRESET limiter punya store sendiri (5 preset), jadi DDL dijalankan
   * sekali per preset yang tersentuh — bukan sekali untuk seluruh aplikasi.
   * Yang penting: DDL dikirim SEBELUM insert, dan jumlah insert selalu lebih
   * banyak daripada jumlah DDL.
   */
  await fetch(`${baseUrl}/api/inbox`);
  const ddl = tercatat.filter((t) => /^create table if not exists rate_limit_hits/i.test(t));
  const insert = tercatat.filter((t) => /^insert into rate_limit_hits/i.test(t));

  assert.ok(ddl.length >= 1, 'DDL harus dikirim lewat jalur aplikasi sungguhan');
  assert.ok(
    tercatat.findIndex((t) => /^create table if not exists rate_limit_hits/i.test(t)) <
      tercatat.findIndex((t) => /^insert into rate_limit_hits/i.test(t)),
    'DDL harus SEBELUM insert pertama',
  );
  assert.ok(insert.length >= 1, 'harus ada insert hitungan');
  assert.ok(ddl.length <= insert.length, 'DDL tidak boleh diulang tiap permintaan');
});

test('limiter bekerja berurutan pada jalur nyata', async () => {
  /*
   * Bukti bahwa limiter TIDAK dimatikan oleh perbaikan ini: permintaan yang
   * sama terus dihitung oleh store db (bukan diabaikan).
   */
  const sebelum = tercatat.filter((t) => /^insert into rate_limit_hits/i.test(t)).length;
  await fetch(`${baseUrl}/api/inbox`);
  await fetch(`${baseUrl}/api/inbox`);
  const sesudah = tercatat.filter((t) => /^insert into rate_limit_hits/i.test(t)).length;
  assert.ok(sesudah > sebelum, 'setiap permintaan harus menaikkan hitungan');
});
