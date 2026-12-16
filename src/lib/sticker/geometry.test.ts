/**
 * Tes geometri lembar stiker 3x6 cm pada 33x54 cm.
 *
 * Klaim di komentar sumber WAJIB dihitung ulang di sini. Saya menulis dugaan
 * "dengan rumus benar: 10 kolom" di komentar — tes ini membuktikan angka
 * sebenarnya, bukan meneruskan dugaan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hitungTataLetak,
  posisiX,
  posisiY,
  jumlahLembar,
  mmKePx,
  pxKeMm,
  ptKeMm,
  mmKePt,
  STIKER_MM,
  LEMBAR_MM,
  JARAK_MM,
} from './geometry';

test('ukuran kanonik sesuai permintaan pemilik', () => {
  assert.equal(STIKER_MM.lebar, 30, 'stiker 3 cm = 30 mm');
  assert.equal(STIKER_MM.tinggi, 60, 'stiker 6 cm = 60 mm');
  assert.equal(LEMBAR_MM.lebar, 330, 'lembar 33 cm = 330 mm');
  assert.equal(LEMBAR_MM.tinggi, 540, 'lembar 54 cm = 540 mm');
  assert.equal(JARAK_MM, 1, 'jarak 0,1 cm = 1 mm');
});

test('jumlah kolom & baris dihitung dari sisa ruang, bukan dari spec', () => {
  const t = hitungTataLetak();
  /*
   * Kolom: n x 30 + (n-1) x 1 <= 330  ->  31n - 1 <= 330  ->  n <= 10,68  ->  10
   * Baris: n x 60 + (n-1) x 1 <= 540  ->  61n - 1 <= 540  ->  n <= 8,87   ->  8
   */
  assert.equal(t.kolom, 10, 'lebar 330 mm memberi 10 kolom stiker 30 mm');
  assert.equal(t.baris, 8, 'tinggi 540 mm memberi 8 baris stiker 60 mm');
  assert.equal(t.perLembar, 80, '10 x 8 = 80 stiker per lembar');
});

test('rumus floor((lembar + jarak) / (ukuran + jarak)) lebih tepat dari floor(lembar / ukuran)', () => {
  /*
   * Inilah jebakan yang membuat kolom hilang. Contoh yang dihitung:
   * lembar 330 mm, stiker 30 mm, jarak 1 mm.
   *   floor(330 / 30) = 11 kolom  ->  butuh 11x30 + 10x1 = 340 mm > 330 : TIDAK MUAT
   *   floor((330 + 1) / (30 + 1)) = floor(331/31) = 10 kolom -> 10x30 + 9x1 = 309 mm : MUAT
   */
  const t = hitungTataLetak();
  const gridKalau11 = 11 * 30 + 10 * 1;
  assert.ok(gridKalau11 > LEMBAR_MM.lebar, `11 kolom butuh ${gridKalau11} mm, melebihi 330 mm`);
  assert.ok(t.gridLebar <= LEMBAR_MM.lebar, `grid ${t.gridLebar} mm harus muat di 330 mm`);
});

test('blok grid berada TEPAT di tengah lembar', () => {
  const t = hitungTataLetak();
  /*
   * Grid lebar = 10x30 + 9x1 = 309 mm -> margin kiri = (330 - 309) / 2 = 10,5 mm
   * Grid tinggi = 8x60 + 7x1 = 487 mm -> margin atas = (540 - 487) / 2 = 26,5 mm
   */
  assert.equal(t.gridLebar, 309);
  assert.equal(t.gridTinggi, 487);
  assert.equal(t.marginX, 10.5, 'margin kiri (330 - 309) / 2');
  assert.equal(t.marginY, 26.5, 'margin atas (540 - 487) / 2');
  assert.equal(t.marginX, t.sisaX / 2, 'kiri = kanan');
  assert.equal(t.marginY, t.sisaY / 2, 'atas = bawah');
});

test('posisi setiap stiker terhitung tanpa tumpang tindih', () => {
  const t = hitungTataLetak();
  const kiri: number[] = [];
  const atas: number[] = [];

  for (let c = 0; c < t.kolom; c++) kiri.push(posisiX(c, t));
  for (let r = 0; r < t.baris; r++) atas.push(posisiY(r, t));

  /* stiker pertama mulai tepat di margin */
  assert.equal(kiri[0], t.marginX);
  assert.equal(atas[0], t.marginY);

  /* stiker terakhir tidak melewati lembar */
  const kananTerakhir = kiri[kiri.length - 1] + STIKER_MM.lebar;
  const bawahTerakhir = atas[atas.length - 1] + STIKER_MM.tinggi;
  assert.ok(kananTerakhir <= LEMBAR_MM.lebar, `tepi kanan ${kananTerakhir} mm melewati lembar`);
  assert.ok(bawahTerakhir <= LEMBAR_MM.tinggi, `tepi bawah ${bawahTerakhir} mm melewati lembar`);

  /* jarak antar kolom tepat 1 mm (0,1 cm), tidak kurang */
  for (let i = 1; i < kiri.length; i++) {
    const celah = kiri[i] - (kiri[i - 1] + STIKER_MM.lebar);
    assert.ok(Math.abs(celah - JARAK_MM) < 1e-9, `celah kolom ${i} = ${celah} mm, harus 1 mm`);
  }
  for (let i = 1; i < atas.length; i++) {
    const celah = atas[i] - (atas[i - 1] + STIKER_MM.tinggi);
    assert.ok(Math.abs(celah - JARAK_MM) < 1e-9, `celah baris ${i} = ${celah} mm, harus 1 mm`);
  }
});

test('jumlah lembar untuk 452 nama nyata', () => {
  const t = hitungTataLetak();
  /*
   * 452 nama / 80 per lembar = 5,65 -> 6 lembar.
   * Halaman terakhir hanya terisi 52 stiker (dari 80), sisa 28 slot kosong.
   */
  assert.equal(jumlahLembar(452, t.perLembar), 6);
  assert.equal(jumlahLembar(80, t.perLembar), 1);
  assert.equal(jumlahLembar(81, t.perLembar), 2);
  assert.equal(jumlahLembar(0, t.perLembar), 0);
  assert.equal(452 - 5 * 80, 52, 'halaman terakhir berisi 52 stiker');
});

test('konversi satuan bolak-balik tanpa kehilangan presisi', () => {
  /* 1 inci = 25,4 mm = 96 px CSS */
  assert.ok(Math.abs(mmKePx(25.4) - 96) < 1e-9);
  assert.ok(Math.abs(pxKeMm(96) - 25.4) < 1e-9);
  assert.ok(Math.abs(mmKePx(LEMBAR_MM.lebar) - 1247.244094488) < 1e-6, '330 mm = 1247,24 px');

  /* 1 pt = 1/72 inci */
  assert.ok(Math.abs(ptKeMm(72) - 25.4) < 1e-9, '72 pt = 1 inci = 25,4 mm');
  assert.ok(Math.abs(mmKePt(25.4) - 72) < 1e-9);
  assert.ok(Math.abs(ptKeMm(11.5) - 4.056944444) < 1e-6, '11,5 pt = 4,057 mm');

  /* bolak-balik */
  for (const mm of [1, 30, 60, 330, 540]) {
    assert.ok(Math.abs(pxKeMm(mmKePx(mm)) - mm) < 1e-9, `bolak-balik ${mm} mm`);
  }
});

test('tata letak tidak pernah menghasilkan angka negatif', () => {
  /* Lembar lebih kecil dari stiker: harus 0, bukan margin negatif. */
  const t = hitungTataLetak(30, 60, 1, 20, 20);
  assert.equal(t.kolom, 0);
  assert.equal(t.baris, 0);
  assert.equal(t.perLembar, 0);
  assert.ok(t.marginX >= 0, `marginX ${t.marginX} tidak boleh negatif`);
  assert.ok(t.marginY >= 0, `marginY ${t.marginY} tidak boleh negatif`);
  assert.equal(t.muat, false);
});
