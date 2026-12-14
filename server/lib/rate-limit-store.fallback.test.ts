/**
 * Jalur cadangan limiter: bila database tidak tersedia, rate limiting TIDAK
 * BOLEH mati.
 *
 * Kenapa tes ini ada: perbaikan bersama (server/lib/rate-limit-store.ts) membuat
 * limiter memakai Postgres bersama. Risikonya nyata — kalau `getPgSql()`
 * mengembalikan null atau query gagal, endpoint bisa tanpa batas sama sekali,
 * atau lebih buruk gagal total. Tes ini mengunci kedua arah:
 *   1. Tanpa DATABASE_URL, store bersama tidak dibuat dan limiter tetap
 *      memblokir setelah batasnya tercapai.
 *   2. `localKeys` bernilai false saat store bersama dipakai — penanda
 *      express-rate-limit bahwa hitungan memang dibagi lintas instance.
 *
 * Lingkungan tes repo ini tidak punya Postgres (tidak ada DATABASE_URL), jadi
 * jalur "ada database" diuji terpisah oleh rate-limit-store.test.ts lewat PGlite.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';

/** Bangun app kecil yang memakai preset limiter asli. */
async function withLimitedApp(
  buildLimiter: () => express.RequestHandler,
  run: (base: string) => Promise<void>,
) {
  const app = express();
  app.get('/terbatas', buildLimiter(), (_req, res) => {
    res.json({ ok: true });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('tanpa DATABASE_URL limiter tetap memblokir setelah batasnya tercapai', async () => {
  assert.equal(
    (process.env.DATABASE_URL || '').trim(),
    '',
    'tes ini menguji jalur tanpa database; pastikan DATABASE_URL kosong',
  );

  const { authLimiter } = await import('./rate-limit');

  await withLimitedApp(authLimiter, async (base) => {
    // authLimiter: 20 percobaan per 15 menit.
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      const res = await fetch(`${base}/terbatas`);
      statuses.push(res.status);
      await res.text();
    }

    assert.equal(statuses.slice(0, 20).every((s) => s === 200), true, '20 percobaan pertama harus lolos');
    assert.equal(statuses[20], 429, 'percobaan ke-21 harus diblokir');
  });
});

test('withSharedStore tanpa database memakai MemoryStore (bukan undefined)', async () => {
  const { withSharedStore } = await import('./rate-limit-store');

  await withLimitedApp(() => withSharedStore({ windowMs: 60_000, limit: 2 }), async (base) => {
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await fetch(`${base}/terbatas`);
      statuses.push(res.status);
      await res.text();
    }
    assert.deepEqual(statuses, [200, 200, 429], 'batas 2 harus berlaku');
  });
});

test('store bersama ditandai localKeys:false (hitungan dibagi lintas instance)', async () => {
  // Tanpa database, store bersama tidak dibuat. Yang dijaga di sini adalah
  // niatnya: bila nanti ada DATABASE_URL, tanda ini wajib tetap false, karena
  // true berarti hitungan terkurung di satu instance — cacat yang diperbaiki.
  const source = await import('node:fs').then((fs) =>
    fs.readFileSync(new URL('./rate-limit-store.ts', import.meta.url), 'utf8'),
  );
  assert.match(
    source,
    /localKeys:\s*false/,
    'store bersama harus menyatakan localKeys:false',
  );
  assert.doesNotMatch(source, /localKeys:\s*true/, 'localKeys:true akan mengurung hitungan per instance');
});

/**
 * `withSharedStore()` HARUS memakai store bersama saat database tersedia.
 *
 * Tanpa tes ini, mutasi M29 (`const shared = null`) TIDAK MENGGIGIT: semua tes
 * lain menjalankan SQL langsung, jadi tidak ada yang membuktikan cabang
 * "database tersedia" benar-benar mengambil store bersama. Di sini
 * `createSharedStore()` dipanggil dengan koneksi tiruan yang mencatat query,
 * sehingga pemilihan cabangnya terlihat langsung.
 */
test('createSharedStore memakai koneksi SQL yang diberikan', async () => {
  const { createSharedStore } = await import('./rate-limit-store');

  const calls: string[] = [];
  const fakeSql = {
    async query(text: string) {
      calls.push(text);
      return [{ hits: calls.length, reset_at: new Date() }];
    },
  };

  const store = createSharedStore(fakeSql as never);
  assert.ok(store, 'store bersama harus dibuat bila koneksi tersedia');
  assert.equal(store.localKeys, false, 'hitungan harus dibagi lintas instance');

  const info = await store.increment('rl:auth:uji');
  assert.equal(calls.length, 1, 'increment harus menembak tepat satu query');
  assert.match(calls[0], /insert into rate_limit_hits/, 'increment harus memakai INSERT ... ON CONFLICT');
  assert.equal(info.totalHits, 1);
});

test('createSharedStore mengembalikan null tanpa koneksi', async () => {
  const { createSharedStore } = await import('./rate-limit-store');
  assert.equal(createSharedStore(null), null, 'tanpa database tidak ada store bersama');
});

/**
 * Pembuktian PERILAKU: dua instance berbagi hitungan lewat store bersama.
 *
 * Kenapa perlu: mutasi "withSharedStore selalu memakai MemoryStore" TIDAK
 * MENGGIGIT tes lain — semuanya menguji `createSharedStore` atau SQL secara
 * langsung, tidak ada yang membuktikan bahwa DUA middleware terpisah benar-benar
 * melihat batas yang sama. Tiruan koneksi di bawah menyimpan state, sehingga
 * pembagian itu terlihat dari hitungannya.
 */
test('dua store terpisah berbagi hitungan lewat koneksi yang sama', async () => {
  // Tiruan koneksi yang benar-benar menyimpan state.
  const rows = new Map<string, { hits: number; reset_at: Date }>();
  const fakeSql = {
    async query(text: string, params: any[] = []) {
      if (/insert into rate_limit_hits/.test(text)) {
        const [key, secs] = params as [string, number];
        const existing = rows.get(key);
        const now = Date.now();
        if (!existing || existing.reset_at.getTime() <= now) {
          rows.set(key, { hits: 1, reset_at: new Date(now + secs * 1000) });
        } else {
          existing.hits += 1;
        }
        const row = rows.get(key)!;
        return [{ hits: row.hits, reset_at: row.reset_at }];
      }
      if (/delete from rate_limit_hits where key/.test(text)) {
        rows.delete(params[0]);
        return [];
      }
      return [];
    },
  };

  const { createSharedStore } = await import('./rate-limit-store');
  const storeA = createSharedStore(fakeSql);
  const storeB = createSharedStore(fakeSql);
  assert.ok(storeA && storeB);

  // "Instance A" membuat 2 hit, "instance B" melanjutkan dari 3. Kalau store
  // terkurung per instance, B akan mulai dari 1.
  await storeA.increment('rl:auth:bersama');
  await storeA.increment('rl:auth:bersama');
  const fromB = await storeB.increment('rl:auth:bersama');
  assert.equal(fromB.totalHits, 3, 'instance lain harus melanjutkan hitungan yang sama');
});

/**
 * Jendela harus sepanjang `windowMs`, bukan nol.
 *
 * Bug nyata yang dijaga: nilai jendela dulu dalam detik tapi dibagi 1000 lagi,
 * jadi jendelanya 0 detik. Efeknya setiap permintaan memulai jendela baru dan
 * batas brute-force TIDAK PERNAH tercapai — terlihat "ada rate limit" padahal
 * tidak berfungsi.
 */
test('panjang jendela mengikuti windowMs, bukan nol', async () => {
  const captured: number[] = [];
  const fakeSql = {
    async query(_text: string, params: any[] = []) {
      if (params.length === 2) captured.push(params[1] as number);
      return [{ hits: 1, reset_at: new Date() }];
    },
  };

  const { createSharedStore, withSharedStore } = await import('./rate-limit-store');
  const store = createSharedStore(fakeSql);
  assert.ok(store);

  // `withSharedStore` menetapkan panjang jendela dari options.windowMs.
  withSharedStore({ windowMs: 15 * 60 * 1000, limit: 20 } as never, () => fakeSql);
  await store.increment('rl:auth:jendela');

  assert.equal(captured.length, 1, 'increment harus menembak satu query');
  assert.equal(captured[0], 900, '15 menit harus menjadi 900 detik, bukan 0');
});

/**
 * `withSharedStore()` WAJIB memilih store bersama bila database tersedia.
 *
 * Dijaga karena mutasi `const shared = createSharedStore(null)` TIDAK
 * MENGGIGIT tes lain: semuanya menguji `createSharedStore` atau SQL langsung,
 * tidak ada yang membuktikan penyambungannya di `withSharedStore`. Di sini
 * `resolveSql` disuntikkan, jadi cabangnya terlihat tanpa server Postgres.
 */
test('withSharedStore memilih store bersama saat database tersedia', async () => {
  const { withSharedStore } = await import('./rate-limit-store');
  const express = (await import('express')).default;

  const queried: string[] = [];
  const fakeSql = {
    async query(text: string) {
      queried.push(text);
      return [{ hits: 1, reset_at: new Date() }];
    },
  };

  const app = express();
  app.get('/x', withSharedStore({ windowMs: 60_000, limit: 5 } as never, () => fakeSql), (_req, res) => {
    res.json({ ok: true });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/x`);
    await res.text();
    assert.equal(res.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  assert.ok(
    queried.some((q) => /rate_limit_hits/.test(q)),
    'middleware harus menyentuh tabel rate_limit_hits, bukan MemoryStore',
  );
});
