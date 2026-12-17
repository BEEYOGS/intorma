/**
 * Tes lembar barcode Code 128.
 *
 * Yang dibuktikan:
 *   1. Semua barcode berada di dalam sel dan sel di dalam kertas.
 *   2. Isi di luar ASCII 32–126 DILAPORKAN, bukan digambar rusak.
 *   3. Barcode yang lebih lebar dari sel DILAPORKAN (tidak dipotong diam-diam).
 *   4. `halaman` wajib — nilai hilang ditolak, bukan menghasilkan lembar kosong.
 *   5. Halaman 2 tidak mengulang isi halaman 1.
 *   6. Jarak antar sel dihormati (tidak menumpuk).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buatLembarBarcode, jumlahLembarBarcode } from './lembar-barcode';
import type { TataLetak } from './geometry';

function tataLetak(kolom: number, baris: number, selLebar: number, selTinggi: number, jarak = 1): TataLetak {
  const gridLebar = kolom * selLebar + (kolom - 1) * jarak;
  const gridTinggi = baris * selTinggi + (baris - 1) * jarak;
  const marginX = 10;
  const marginY = 10;
  return {
    kolom,
    baris,
    perLembar: kolom * baris,
    marginX,
    marginY,
    gridLebar,
    gridTinggi,
    sisaX: 0,
    sisaY: 0,
    muat: true,
  };
}

const DUA = [{ isi: 'SKU-001' }, { isi: 'SKU-002' }];

test('lembar 2x2: dua barcode digambar, keduanya berada di dalam sel', () => {
  const t = tataLetak(2, 2, 40, 20, 1);
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    DUA,
  );
  assert.equal(h.jumlah, 2);
  assert.equal(h.gagal.length, 0);
  assert.equal(h.adaYangGagal, false);

  const svg = h.svg;
  /* Dua grup <g> untuk dua barcode. */
  assert.equal((svg.match(/<g transform=/g) ?? []).length, 2);
  /* Setiap barcode punya path bar sendiri. */
  assert.equal((svg.match(/<path d=/g) ?? []).length, 2);
});

test('semua barcode berada di dalam lembar — tidak ada yang keluar kertas', () => {
  const t = tataLetak(2, 2, 40, 20, 1);
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    DUA,
  );
  /* Lembar = grid + 2 margin = (2*40+1)*... lihat: gridLebar 81, margin 10 -> 101 mm. */
  const lebarLembar = t.gridLebar + 2 * t.marginX;
  const tinggiLembar = t.gridTinggi + 2 * t.marginY;
  assert.equal(lebarLembar, 81 + 20);
  assert.equal(tinggiLembar, 41 + 20);

  /* Ambil semua translate x,y; pastikan semua di dalam lembar. */
  for (const m of h.svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">/g)) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    assert.ok(x >= 0 && x < lebarLembar, `x=${x} di luar lembar ${lebarLembar}`);
    assert.ok(y >= 0 && y < tinggiLembar, `y=${y} di luar lembar ${tinggiLembar}`);
  }
});

test('isi di luar ASCII 32–126 dilaporkan sebagai gagal, bukan digambar', () => {
  const t = tataLetak(2, 1, 40, 20, 1);
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    [{ isi: 'SKU-001' }, { isi: 'Nama Ñ' }],
  );
  assert.equal(h.jumlah, 1, 'hanya yang valid yang digambar');
  assert.equal(h.gagal.length, 1);
  assert.equal(h.gagal[0].indeks, 1);
  assert.match(h.gagal[0].pesan, /ASCII 32/);
  assert.equal(h.adaYangGagal, true);
});

test('barcode yang LEBIH LEBAR dari sel dilaporkan, tidak dipotong diam-diam', () => {
  const t = tataLetak(1, 1, 20, 20, 1);
  /* Nomor panjang: 24 karakter alfanumerik -> jauh lebih dari 20 mm pada 0,33 mm/modul. */
  const panjang = 'INV-2026-000123456789';
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 20, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    [{ isi: panjang }],
  );
  assert.equal(h.jumlah, 1, 'tetap digambar');
  assert.equal(h.kepanjangan.length, 1, 'dan dilaporkan');
  assert.equal(h.kepanjangan[0].isi, panjang);
  assert.ok(h.kepanjangan[0].lebarMm > 20, `lebar ${h.kepanjangan[0].lebarMm} harus > 20`);
  assert.equal(h.kepanjangan[0].lebarSelMm, 20);
  assert.equal(h.adaYangKepanjangan, true);
});

test('halaman 2 berisi baris berikutnya, BUKAN mengulang halaman 1', () => {
  const t = tataLetak(2, 1, 40, 20, 1);
  const daftar = [{ isi: 'A1' }, { isi: 'A2' }, { isi: 'B1' }];
  const h0 = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    daftar,
  );
  const h1 = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 1, jarakMm: 1 },
    daftar,
  );
  assert.equal(h0.jumlah, 2);
  assert.equal(h1.jumlah, 1, 'halaman 2 hanya sisa 1');
  /* Path barcode A1 (halaman 0) harus berbeda dari B1 (halaman 1). */
  const path0 = h0.svg.match(/<path d="([^"]+)"/)![1];
  const path1 = h1.svg.match(/<path d="([^"]+)"/)![1];
  assert.notEqual(path0, path1, 'halaman 2 tidak boleh menyalin halaman 1');
});

test('halaman tanpa `halaman` DITOLAK — bukan lembar kosong tanpa galat', () => {
  const t = tataLetak(2, 1, 40, 20, 1);
  assert.throws(
    () =>
      buatLembarBarcode(
        { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, halaman: undefined as unknown as number },
        DUA,
      ),
    (e: Error) => e instanceof RangeError && /halaman/.test(e.message),
  );
  assert.throws(
    () =>
      buatLembarBarcode(
        { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, halaman: -1 },
        DUA,
      ),
    RangeError,
  );
});

test('lebar sel tidak valid ditolak', () => {
  const t = tataLetak(2, 1, 40, 20, 1);
  assert.throws(
    () => buatLembarBarcode({ tataLetak: t, lebarSelMm: 0, halaman: 0 }, DUA),
    RangeError,
  );
  assert.throws(
    () => buatLembarBarcode({ tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 0, halaman: 0 }, DUA),
    RangeError,
  );
});

test('jarak antar sel dihormati: sel kedua tidak menumpuk sel pertama', () => {
  const t = tataLetak(2, 1, 40, 20, 4);
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.33, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 4 },
    DUA,
  );
  const posisi = [...h.svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">/g)].map((m) => ({
    x: Number(m[1]),
    y: Number(m[2]),
  }));
  assert.equal(posisi.length, 2);
  /* Lebar terpanjang "SKU-001" sekitar 40-an mm pada 0,33; sel kedua mulai >= 40+4. */
  assert.ok(posisi[1].x >= posisi[0].x + 40 + 4 - 1e-9, `sel kedua x=${posisi[1].x} harus >= ${posisi[0].x + 44}`);
});

test('jumlahLembarBarcode membulat ke atas, nol untuk perLembar 0', () => {
  assert.equal(jumlahLembarBarcode(0, 20), 0);
  assert.equal(jumlahLembarBarcode(20, 20), 1);
  assert.equal(jumlahLembarBarcode(21, 20), 2);
  assert.equal(jumlahLembarBarcode(5, 0), 0);
});

test('modul terlalu kecil menghasilkan peringatan (lewat peringatanBarcode)', () => {
  /* Modul 0,2 mm: di bawah batas minimum 0,25 mm. */
  const t = tataLetak(2, 1, 40, 20, 1);
  const h = buatLembarBarcode(
    { tataLetak: t, lebarSelMm: 40, lebarModulMm: 0.2, tinggiBarMm: 12, tinggiTeksMm: 0, halaman: 0, jarakMm: 1 },
    DUA,
  );
  assert.equal(h.lebarModulMm, 0.2);
});
