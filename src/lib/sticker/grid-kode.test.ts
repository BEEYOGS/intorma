import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungGridKode, keTataLetakKode, jumlahLembarKode, posisiSelKode } from './grid-kode';

test('A4 dengan QR 20 mm: 8 kolom x 8 baris = 64 per lembar', () => {
  /*
   * Dihitung tangan: kertas 210x297, sel 20x28 (QR 20 + keterangan 8),
   * jarak 4, margin min 8.
   *   kolom = floor((210 - 16 + 4) / (20 + 4)) = floor(198/24) = 8
   *   baris = floor((297 - 16 + 4) / (28 + 4)) = floor(285/32) = 8
   */
  const g = hitungGridKode({ kertasLebar: 210, kertasTinggi: 297, selLebar: 20, selTinggi: 28, jarak: 4, marginMin: 8 });
  assert.equal(g.kolom, 8);
  assert.equal(g.baris, 8);
  assert.equal(g.perLembar, 64);
  assert.equal(g.muat, true);
});

test('SEMUA sel berada di dalam kertas — tidak ada yang keluar', () => {
  /*
   * Ini klaim terpenting: kalau satu sel saja keluar kertas, cetakan terpotong.
   * Diperiksa untuk semua kombinasi ukuran yang menyokong keadaanan.
   */
  const kasus = [
    { kertasLebar: 210, kertasTinggi: 297, selLebar: 20, selTinggi: 28 },
    { kertasLebar: 210, kertasTinggi: 297, selLebar: 15, selTinggi: 23 },
    { kertasLebar: 210, kertasTinggi: 297, selLebar: 40, selTinggi: 48 },
    { kertasLebar: 330, kertasTinggi: 540, selLebar: 20, selTinggi: 28 },
    { kertasLebar: 297, kertasTinggi: 420, selLebar: 30, selTinggi: 38 },
  ];
  for (const k of kasus) {
    const g = hitungGridKode({ ...k, jarak: 4, marginMin: 8 });
    assert.ok(g.muat, `grid harus muat untuk ${JSON.stringify(k)}`);
    for (let i = 0; i < g.perLembar; i++) {
      const { x, y } = posisiSelKode(g, i);
      assert.ok(x >= 0, `sel ${i} x=${x} < 0`);
      assert.ok(y >= 0, `sel ${i} y=${y} < 0`);
      assert.ok(x + g.selLebar <= k.kertasLebar + 1e-9, `sel ${i} kanan ${x + g.selLebar} > ${k.kertasLebar}`);
      assert.ok(y + g.selTinggi <= k.kertasTinggi + 1e-9, `sel ${i} bawah ${y + g.selTinggi} > ${k.kertasTinggi}`);
    }
  }
});

test('sel TIDAK tumpang tindih: jarak antar sel minimal sebesar jarak', () => {
  const g = hitungGridKode({ kertasLebar: 210, kertasTinggi: 297, selLebar: 20, selTinggi: 28, jarak: 4, marginMin: 8 });
  /* Bandingkan sel berurutan dalam satu baris dan antar baris. */
  for (let i = 0; i < g.perLembar; i++) {
    const a = posisiSelKode(g, i);
    if ((i + 1) % g.kolom !== 0 && i + 1 < g.perLembar) {
      const b = posisiSelKode(g, i + 1);
      assert.ok(b.x >= a.x + g.selLebar + g.jarak - 1e-9, `sel ${i} dan ${i + 1} terlalu rapat`);
    }
    if (i + g.kolom < g.perLembar) {
      const c = posisiSelKode(g, i + g.kolom);
      assert.ok(c.y >= a.y + g.selTinggi + g.jarak - 1e-9, `sel ${i} dan ${i + g.kolom} terlalu rapat`);
    }
  }
});

test('rumus pakai (lembar + jarak) / (ukuran + jarak), bukan lembar / ukuran', () => {
  /*
   * Kasus tepi yang membedakan kedua rumus: kertas 210, sel 20, jarak 4,
   * margin 0. floor(210/20) = 10, tetapi 10 sel selebar 20 + 9 jarak 4 = 236
   * mm > 210 mm — MUSTAHIL. Rumus benar: floor((210 + 4)/24) = 8, dan
   * 8*20 + 7*4 = 188 mm <= 210 mm. OK.
   */
  const g = hitungGridKode({ kertasLebar: 210, kertasTinggi: 210, selLebar: 20, selTinggi: 20, jarak: 4, marginMin: 0 });
  assert.equal(g.kolom, 8, 'bukan 10: rumus lama akan meluber');
  const lebarGrid = g.kolom * 20 + (g.kolom - 1) * 4;
  assert.ok(lebarGrid <= 210, `grid ${lebarGrid} mm <= 210 mm`);
});

test('grid terlalu besar TIDAK muat: dilaporkan, bukan dipaksa', () => {
  const g = hitungGridKode({ kertasLebar: 100, kertasTinggi: 100, selLebar: 120, selTinggi: 20, jarak: 4, marginMin: 8 });
  assert.equal(g.kolom, 0);
  assert.equal(g.perLembar, 0);
  assert.equal(g.muat, false);
});

test('sel ditengahkan pada kertas', () => {
  const g = hitungGridKode({ kertasLebar: 210, kertasTinggi: 297, selLebar: 20, selTinggi: 28, jarak: 4, marginMin: 8 });
  const lebarGrid = g.kolom * 20 + (g.kolom - 1) * 4;
  const tinggiGrid = g.baris * 28 + (g.baris - 1) * 4;
  assert.ok(Math.abs(g.marginX - (210 - lebarGrid) / 2) < 1e-9);
  assert.ok(Math.abs(g.marginY - (297 - tinggiGrid) / 2) < 1e-9);
  /* Margin kiri dan kanan sama. */
  assert.ok(Math.abs(g.marginX - (210 - lebarGrid - g.marginX)) < 1e-9);
});

test('keTataLetakKode: ukuran lembar hasil = ukuran kertas (tidak ada sel terpotong)', () => {
  /*
   * Lembar QR/barcode menghitung ukuran SVG dari gridLebar + 2*marginX.
   * Kalau jembatan ini salah, SVG yang dihasilkan lebih kecil dari kertas dan
   * kolom terakhir terpotong — atau lebih besar dan marginnya hilang.
   */
  for (const k of [
    { kertasLebar: 210, kertasTinggi: 297, selLebar: 20, selTinggi: 20 },
    { kertasLebar: 330, kertasTinggi: 540, selLebar: 50, selTinggi: 16 },
  ]) {
    const g = hitungGridKode({ ...k, jarak: 4, marginMin: 8 });
    const t = keTataLetakKode(g);
    assert.equal(t.gridLebar + 2 * t.marginX, k.kertasLebar, 'lebar lembar = lebar kertas');
    assert.equal(t.gridTinggi + 2 * t.marginY, k.kertasTinggi, 'tinggi lembar = tinggi kertas');
    assert.equal(t.perLembar, t.kolom * t.baris);
    assert.equal(t.muat, g.muat);
  }
});

test('jumlahLembarKode membulat ke atas, nol untuk perLembar 0', () => {
  assert.equal(jumlahLembarKode(0, 64), 0);
  assert.equal(jumlahLembarKode(1, 64), 1);
  assert.equal(jumlahLembarKode(64, 64), 1);
  assert.equal(jumlahLembarKode(65, 64), 2, 'sisa 1 tetap harus lembar');
  assert.equal(jumlahLembarKode(452, 64), 8);
  assert.equal(jumlahLembarKode(10, 0), 0);
});
