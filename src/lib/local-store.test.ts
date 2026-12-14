/**
 * Cacat yang dijaga: `intorma-recent-orders` ditulis oleh `OrderPage.tsx` dengan
 * `JSON.parse(...) as string[]` tanpa penjaga bentuk, lalu `.filter` dipanggil
 * pada hasilnya. Bila isinya bukan array, baris itu melempar dan ditelan
 * `catch {}` — kode pesanan tidak tersimpan, tanpa tanda apa pun di UI.
 *
 * Dibuktikan di browser sebelum modul ini ada: isi `{"a":1}`, `"INT-999"`, dan
 * `42` semuanya membuat `saved.filter(...)` melempar TypeError.
 *
 * Tes ini memakai `Storage` palsu, jadi tidak butuh browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prependUnique, readStringList, LIST_STORAGE_KEYS, STORAGE_KEYS } from './local-store';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const __FILE__ = fileURLToPath(import.meta.url);

/** Tiruan `Storage` minimal; bisa dibuat melempar untuk menguji mode privat. */
function fakeStorage(initial: Record<string, string> = {}, opts: { throwOnSet?: boolean } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => {
      if (opts.throwOnSet) throw new DOMException('penuh', 'QuotaExceededError');
      map.set(k, v);
    },
    /** Hanya untuk tes: baca isi mentah. */
    _raw: (k: string) => map.get(k),
  } as unknown as Storage & { _raw: (k: string) => string | undefined };
}

const KEY = STORAGE_KEYS.recentOrders;

test('isi rusak dibaca sebagai daftar kosong, bukan lemparan', () => {
  /*
   * Inilah bentuk data yang dulu merusak fitur. Semuanya harus aman.
   */
  const rusak = ['{"a":1}', '"INT-999"', '42', 'null', 'true', 'bukan json', '[]'];
  for (const isi of rusak) {
    const storage = fakeStorage({ [KEY]: isi });
    assert.deepEqual(readStringList(KEY, storage), [], `isi ${isi} harus jadi daftar kosong`);
  }
});

test('daftar normal dipertahankan apa adanya', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['INT-001', 'INT-002']) });
  assert.deepEqual(readStringList(KEY, storage), ['INT-001', 'INT-002']);
});

test('elemen yang bukan string disaring, bukan dibuang semuanya', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['INT-001', 7, null, { a: 1 }, 'INT-002']) });
  assert.deepEqual(readStringList(KEY, storage), ['INT-001', 'INT-002']);
});

test('elemen kosong dan terlalu panjang disaring', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['INT-001', '', '   ', 'x'.repeat(200)]) });
  assert.deepEqual(readStringList(KEY, storage), ['INT-001']);
});

test('duplikat dihapus, urutan dipertahankan', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['INT-002', 'INT-001', 'INT-002']) });
  assert.deepEqual(readStringList(KEY, storage), ['INT-002', 'INT-001']);
});

test('prependUnique MEMPERBAIKI data rusak, bukan gagal menyimpan', () => {
  /*
   * Skenario yang dulu gagal: pelanggan punya data rusak, lalu membuat pesanan
   * baru. Dulu `prev.filter` melempar dan tidak ada yang tersimpan.
   */
  const storage = fakeStorage({ [KEY]: '{"a":1}' });

  const hasil = prependUnique(KEY, 'INT-NEW', { storage });

  assert.deepEqual(hasil, ['INT-NEW'], 'kode baru harus tersimpan');
  assert.deepEqual(
    JSON.parse(storage._raw(KEY)!),
    ['INT-NEW'],
    'penyimpanan harus ditulis ulang dengan bentuk yang benar',
  );
  assert.deepEqual(readStringList(KEY, storage), ['INT-NEW']);
});

test('prependUnique menaruh kode baru di depan dan membatasi jumlahnya', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['A', 'B', 'C']) });
  assert.deepEqual(prependUnique(KEY, 'D', { storage, limit: 3 }), ['D', 'A', 'B']);
});

test('kode yang sama tidak diduplikasi', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['A', 'B']) });
  assert.deepEqual(prependUnique(KEY, 'B', { storage }), ['B', 'A']);
});

test('penyimpanan penuh tidak melempar dan tetap mengembalikan daftar', () => {
  /*
   * Mode privat Safari / kuota habis: `setItem` melempar. Pemanggil tetap harus
   * mendapat daftar untuk sesi ini, dan halaman tidak boleh crash.
   */
  const storage = fakeStorage({}, { throwOnSet: true });
  const hasil = prependUnique(KEY, 'INT-001', { storage });
  assert.deepEqual(hasil, ['INT-001']);
});

test('tanpa storage (SSR/privat) semua fungsi tetap aman', () => {
  assert.deepEqual(readStringList(KEY, undefined), []);
  assert.deepEqual(prependUnique(KEY, 'INT-001', { storage: undefined }), ['INT-001']);
});

test('nilai kosong tidak menulis apa pun', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify(['A']) });
  assert.deepEqual(prependUnique(KEY, '   ', { storage }), ['A']);
  assert.equal(storage._raw(KEY), JSON.stringify(['A']), 'penyimpanan tidak boleh berubah');
});

test('tidak ada berkas yang menulis kunci daftar secara langsung', () => {
  /*
   * Penjaga repo: cacat `intorma-recent-orders` lahir dari penulisan langsung
   * (`setItem(kunci, JSON.stringify(...))`) yang tidak membaca ulang dengan
   * benar. Aturan ini mencegah salinan ke-3 muncul lagi di masa depan.
   *
   * Penulisan lewat `prependUnique` dikecualikan — itulah jalur yang benar.
   */
  const SRC = path.join(ROOT, 'src');
  const pelanggaran: string[] = [];

  const jelajah = (dir: string) => {
    for (const entri of fs.readdirSync(dir, { withFileTypes: true })) {
      const penuh = path.join(dir, entri.name);
      if (entri.isDirectory()) {
        jelajah(penuh);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entri.name)) continue;
      if (penuh === __FILE__) continue; // tes ini sendiri menyebut nama kuncinya

      const isi = fs.readFileSync(penuh, 'utf8');
      for (const kunci of LIST_STORAGE_KEYS) {
        // setItem('kunci' langsung, atau lewat konstanta STORAGE_KEYS.xxx
        const pola = new RegExp(
          `\\.setItem\\(\\s*(['"\`]${kunci}['"\`]|STORAGE_KEYS\\.\\w+)\\s*,`,
        );
        if (pola.test(isi)) {
          pelanggaran.push(`${path.relative(ROOT, penuh)} menulis "${kunci}" langsung`);
        }
      }
    }
  };

  jelajah(SRC);
  assert.deepEqual(pelanggaran, [], 'pakai prependUnique(), bukan setItem langsung:\n  ' + pelanggaran.join('\n  '));
});

test('kunci daftar yang dijaga memang berisi key yang dicari', () => {
  // Guard tidak boleh diam-diam kosong: kalau LIST_STORAGE_KEYS kosong, tes di
  // atas akan lulus tanpa memeriksa apa pun.
  assert.ok(LIST_STORAGE_KEYS.length >= 2, 'daftar kunci yang dijaga harus terisi');
  assert.ok(LIST_STORAGE_KEYS.includes('intorma-recent-orders'));
});
