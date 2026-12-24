/**
 * Alur ekspor penuh Alat QR & Barcode: dari daftar baris → grid → lembar SVG.
 *
 * Mengikuti persis yang dilakukan halaman `AdminQrBarcodePage`: opsi A4/QR 20mm
 * dan A4/barcode sel 50mm. Yang dibuktikan di tingkat lembar (bukan hanya unit):
 *   - ukuran SVG = ukuran kertas (tidak ada yang terpotong)
 *   - jumlah kode per lembar sesuai grid
 *   - semua <path> berada di dalam kertas
 *   - halaman berikutnya tidak mengulang halaman sebelumnya
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buatLembarQr } from './lembar-qr';
import { buatLembarBarcode } from './lembar-barcode';
import { hitungGridKode, keTataLetakKode, jumlahLembarKode, posisiSelKode } from './grid-kode';

const KERTAS_A4 = { widthMm: 210, heightMm: 297 };

function viewBox(svg: string): { lebar: number; tinggi: number } {
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  assert.ok(m, 'SVG harus punya viewBox');
  return { lebar: Number(m[1]), tinggi: Number(m[2]) };
}

function semuaXY(svg: string): { x: number; y: number }[] {
  const hasil: { x: number; y: number }[] = [];
  for (const m of svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">/g)) {
    hasil.push({ x: Number(m[1]), y: Number(m[2]) });
  }
  return hasil;
}

test('alur QR default (A4, QR 20 mm): 8x11 = 88 per lembar, SVG = 210x297 mm', () => {
  const grid = hitungGridKode({
    kertasLebar: KERTAS_A4.widthMm,
    kertasTinggi: KERTAS_A4.heightMm,
    selLebar: 20,
    selTinggi: 20,
    jarak: 4,
    marginMin: 8,
  });
  /*
   * sel 20x20, jarak 4, margin min 8 pada A4 210x297:
   *   kolom = floor((210 - 16 + 4) / 24) = 8
   *   baris = floor((297 - 16 + 4) / 24) = 11   -> 88 per lembar
   */
  assert.equal(grid.kolom, 8);
  assert.equal(grid.baris, 11);
  assert.equal(grid.perLembar, 88);
  assert.equal(jumlahLembarKode(89, grid.perLembar), 2);

  const data = Array.from({ length: 89 }, (_, i) => ({ isi: `https://in-torma.vercel.app/hadir/${i + 1}` }));
  const t = keTataLetakKode(grid);

  const h0 = buatLembarQr(
    { tataLetak: t, ukuranMm: 20, halaman: 0, koreksi: 'M', jarakMm: 4, garisPotong: true },
    data,
  );
  const h1 = buatLembarQr(
    { tataLetak: t, ukuranMm: 20, halaman: 1, koreksi: 'M', jarakMm: 4, garisPotong: true },
    data,
  );

  assert.equal(h0.jumlah, 88, 'lembar 1 penuh');
  assert.equal(h1.jumlah, 1, 'lembar 2 berisi sisa 1');
  assert.deepEqual(viewBox(h0.svg), { lebar: 210, tinggi: 297 });

  /* Semua QR di halaman 0 berada di dalam kertas. */
  const pos = semuaXY(h0.svg);
  assert.equal(pos.length, 88);
  for (const p of pos) {
    assert.ok(p.x >= 0 && p.x + 20 <= 210 + 1e-6, `x=${p.x} keluar kertas`);
    assert.ok(p.y >= 0 && p.y + 20 <= 297 + 1e-6, `y=${p.y} keluar kertas`);
  }

  /* Posisi sel = marginX + kolom*(20+4): dua kolom pertama berselisih 24 mm. */
  const xs = [...new Set(pos.map((p) => p.x))].sort((a, b) => a - b);
  assert.ok(Math.abs(xs[1] - xs[0] - 24) < 0.5, 'jarak kolom 20 + 4 = 24 mm');

  /* Halaman 2 memuat QR yang BERBEDA dari halaman 1 (bukan salinan). */
  const path0 = h0.svg.match(/<path d="([^"]+)"/)![1];
  const path1 = h1.svg.match(/<path d="([^"]+)"/)![1];
  assert.notEqual(path0, path1, 'QR halaman 2 tidak boleh sama dengan halaman 1');
});

test('alur barcode (A4, sel 50 mm): semua barcode di dalam sel dan kertas', () => {
  const grid = hitungGridKode({
    kertasLebar: KERTAS_A4.widthMm,
    kertasTinggi: KERTAS_A4.heightMm,
    selLebar: 50,
    selTinggi: 16,
    jarak: 4,
    marginMin: 8,
  });
  assert.ok(grid.muat);
  const t = keTataLetakKode(grid);
  /* Lebar 50 mm muat kolom 3 kali (3*50 + 2*4 = 158 <= 194). */
  assert.equal(grid.kolom, 3);

  const data = Array.from({ length: grid.perLembar + 1 }, (_, i) => ({ isi: `SKU-${String(i + 1).padStart(4, '0')}` }));
  const h0 = buatLembarBarcode(
    {
      tataLetak: t,
      lebarSelMm: 50,
      lebarModulMm: 0.33,
      tinggiBarMm: 12,
      tinggiTeksMm: 0,
      halaman: 0,
      jarakMm: 4,
      garisPotong: true,
    },
    data,
  );
  assert.equal(h0.jumlah, grid.perLembar);
  assert.equal(h0.gagal.length, 0);
  assert.deepEqual(viewBox(h0.svg), { lebar: 210, tinggi: 297 });

  const pos = semuaXY(h0.svg);
  assert.equal(pos.length, grid.perLembar);
  for (const p of pos) {
    assert.ok(p.x >= 0 && p.x <= 210, `x=${p.x} keluar kertas`);
    assert.ok(p.y >= 0 && p.y + 16 <= 297 + 1e-6, `y=${p.y} keluar kertas`);
  }

  /* Jarak antar sel dalam satu baris = 50 + 4 = 54 mm. */
  const xs = [...new Set(pos.map((p) => p.x))].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] - xs[i - 1] >= 50, `kolom ${i} terlalu rapat: ${xs[i] - xs[i - 1]}`);
  }
});

test('posisiSelKode sama dengan posisi <g> yang ditulis lembar QR', () => {
  /*
   * Kalau dua perhitungan posisi ini berbeda, pratinjau grid di UI akan
   * menjanjikan letak yang tidak sama dengan hasil cetak. Dikunci di sini.
   */
  const grid = hitungGridKode({
    kertasLebar: KERTAS_A4.widthMm,
    kertasTinggi: KERTAS_A4.heightMm,
    selLebar: 20,
    selTinggi: 20,
    jarak: 4,
    marginMin: 8,
  });
  const t = keTataLetakKode(grid);
  /* Cukup untuk mengisi satu baris penuh (8 kolom) + masuk baris kedua. */
  const jumlah = grid.kolom + 1;
  const h = buatLembarQr(
    { tataLetak: t, ukuranMm: 20, halaman: 0, koreksi: 'M', jarakMm: 4 },
    Array.from({ length: jumlah }, (_, i) => ({ isi: `QQ-${String(i).padStart(3, '0')}` })),
  );

  const pos = semuaXY(h.svg);
  assert.equal(pos.length, jumlah);
  for (let i = 0; i < jumlah; i++) {
    const harap = posisiSelKode(grid, i);
    /* qx = x0 + (20 - sisi)/2; sisi <= 20, offset sama untuk semua (isi sama panjang). */
    const selisihX = pos[i].x - harap.x;
    assert.ok(selisihX >= -0.01 && selisihX <= 20, `sel ${i}: x=${pos[i].x} vs ${harap.x}`);
    assert.ok(Math.abs(pos[i].y - harap.y) < 0.01, `sel ${i}: y=${pos[i].y} vs ${harap.y}`);
  }

  /*
   * Selisih antar sel (bukan posisi mutlak) WAJIB sama dengan selLebar + jarak.
   * Tanpa ini, MUTASI-R3 (posisiSelKode mengabaikan jarak) lolos: x absolut
   * masih "masuk akal" karena selisihnya tertutup offset penengahan QR.
   */
  for (let i = 1; i < jumlah; i++) {
    if (i % grid.kolom === 0) continue; // pindah baris, bukan pindah kolom
    const d = pos[i].x - pos[i - 1].x;
    assert.ok(
      Math.abs(d - (20 + 4)) < 0.01,
      `jarak kolom ${i} = ${d}, harus 24 mm (sel 20 + jarak 4)`,
    );
  }
});
