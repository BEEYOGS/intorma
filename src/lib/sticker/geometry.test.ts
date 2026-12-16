/**
 * Tes geometri lembar stiker 6x3 cm (landscape) pada 33x54 cm.
 *
 * KOREKSI PENTING yang dikunci tes ini: saya sempat menafsirkan "3x6cm"
 * sebagai lebar 3 cm x tinggi 6 cm (potret) sehingga modul memakai 30x60 mm.
 * Itu salah dan bertentangan dengan spec, yang menulis "60 mm x 30 mm,
 * Landscape" dan "lebar efektif teks 52 mm" (= 60 - 2x4). Tes pertama di
 * bawah gagal bila tafsir salah itu kembali.
 *
 * Klaim di komentar sumber WAJIB dihitung ulang di sini, bukan diteruskan.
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
  PADDING_MM,
  LEBAR_TEKS_MM,
  ORIENTASI_STIKER,
  MM_PER_CM,
} from './geometry';

test('ukuran stiker 6 x 3 cm landscape, sesuai spec dan logika label nama', () => {
  assert.equal(STIKER_MM.lebar, 60, 'stiker 6 cm lebar = 60 mm');
  assert.equal(STIKER_MM.tinggi, 30, 'stiker 3 cm tinggi = 30 mm');
  assert.equal(ORIENTASI_STIKER, 'landscape', 'label nama memanjang, bukan kartu nama');
  assert.ok(STIKER_MM.lebar > STIKER_MM.tinggi, 'lebar harus lebih besar dari tinggi');
  assert.equal(LEMBAR_MM.lebar, 330, 'lembar 33 cm = 330 mm');
  assert.equal(LEMBAR_MM.tinggi, 540, 'lembar 54 cm = 540 mm');
  assert.equal(JARAK_MM, 1, 'jarak 0,1 cm = 1 mm');
  assert.equal(MM_PER_CM, 10);
});

test('area aman teks memberi lebar efektif 52 mm seperti spec', () => {
  /*
   * Spec §"Area Aman": padding 4 mm kiri-kanan, lebar efektif teks maksimal
   * 52 mm. Angka ini adalah bukti terkuat bahwa lebar stiker 60 mm:
   * 60 - 2x4 = 52. Dengan lebar 30 mm hasilnya 22 mm dan tidak konsisten
   * dengan aturan pemenggalan baris di spec.
   */
  assert.equal(PADDING_MM.x, 4);
  assert.equal(PADDING_MM.y, 3);
  assert.equal(LEBAR_TEKS_MM, 52, '60 mm - 2 x 4 mm = 52 mm');
  assert.equal(LEBAR_TEKS_MM, STIKER_MM.lebar - 2 * PADDING_MM.x);
});

test('jumlah kolom & baris dihitung dari sisa ruang, bukan dari klaim spec', () => {
  const t = hitungTataLetak();
  /*
   * Kolom: n x 60 + (n-1) x 1 <= 330  ->  61n - 1 <= 330  ->  n <= 5,42  ->  5
   * Baris: n x 30 + (n-1) x 1 <= 540  ->  31n - 1 <= 540  ->  n <= 17,45 ->  17
   *
   * Spec menulis "5 kolom x 16 baris = 80" tetapi mengabaikan jarak 0,1 mm.
   * Dengan jarak itu 17 baris MUAT: 17x30 + 16x1 = 526 mm <= 540 mm.
   * Karena itu kapasitas sebenarnya 85, bukan 80. Tes ini mengunci hasil
   * hitungan, bukan angka spec yang salah.
   */
  assert.equal(t.kolom, 5, 'lebar 330 mm memberi 5 kolom stiker 60 mm');
  assert.equal(t.baris, 17, 'tinggi 540 mm memberi 17 baris stiker 30 mm');
  assert.equal(t.perLembar, 85, '5 x 17 = 85 stiker per lembar');

  /* Bukti bahwa 18 baris tidak muat. */
  const gridKalau18 = 18 * 30 + 17 * 1;
  assert.ok(gridKalau18 > LEMBAR_MM.tinggi, `18 baris butuh ${gridKalau18} mm > 540 mm`);
});

test('rumus floor((lembar + jarak) / (ukuran + jarak)) lebih tepat dari floor(lembar / ukuran)', () => {
  /*
   * Contoh yang dihitung: lembar 330 mm, stiker 60 mm, jarak 1 mm.
   *   floor(330 / 60) = 5 kolom  ->  kebetulan sama, tapi:
   *   floor((330 + 1) / (60 + 1)) = floor(331/61) = 5 kolom -> 5x60 + 4x1 = 304 mm
   *
   * Jebakan terlihat pada baris: tinggi 540, stiker 30, jarak 1.
   *   floor(540 / 30) = 18 -> 18x30 + 17x1 = 557 mm > 540 : PALSU, tidak muat
   *   floor((540 + 1) / (30 + 1)) = floor(541/31) = 17 -> 17x30 + 16x1 = 526 mm : MUAT
   */
  const t = hitungTataLetak();
  const gridKalau18 = 18 * 30 + 17 * 1;
  assert.ok(gridKalau18 > LEMBAR_MM.tinggi, `rumus floor(lembar/ukuran) memberi 18 baris = ${gridKalau18} mm, MELUBER`);
  assert.ok(t.gridTinggi <= LEMBAR_MM.tinggi, `grid ${t.gridTinggi} mm harus muat di 540 mm`);
});

test('blok grid berada TEPAT di tengah lembar', () => {
  const t = hitungTataLetak();
  /*
   * Grid lebar = 5x60 + 4x1 = 304 mm -> margin kiri = (330 - 304) / 2 = 13 mm
   * Grid tinggi = 17x30 + 16x1 = 526 mm -> margin atas = (540 - 526) / 2 = 7 mm
   */
  assert.equal(t.gridLebar, 304);
  assert.equal(t.gridTinggi, 526);
  assert.equal(t.marginX, 13, 'margin kiri (330 - 304) / 2');
  assert.equal(t.marginY, 7, 'margin atas (540 - 526) / 2');
  assert.equal(t.marginX, t.sisaX / 2, 'kiri = kanan');
  assert.equal(t.marginY, t.sisaY / 2, 'atas = bawah');
  assert.ok(t.muat, 'tata letak harus muat');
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
   * 452 nama / 85 per lembar = 5,32 -> 6 lembar.
   * Halaman terakhir berisi 452 - 5x85 = 27 stiker, sisa 58 slot kosong.
   */
  assert.equal(jumlahLembar(452, t.perLembar), 6);
  assert.equal(jumlahLembar(85, t.perLembar), 1);
  assert.equal(jumlahLembar(86, t.perLembar), 2);
  assert.equal(jumlahLembar(0, t.perLembar), 0);
  assert.equal(452 - 5 * 85, 27, 'halaman terakhir berisi 27 stiker');
});

test('konversi satuan bolak-balik tanpa kehilangan presisi', () => {
  /* 1 inci = 25,4 mm = 96 px CSS */
  assert.ok(Math.abs(mmKePx(25.4) - 96) < 1e-9);
  assert.ok(Math.abs(pxKeMm(96) - 25.4) < 1e-9);
  assert.ok(Math.abs(mmKePx(LEMBAR_MM.lebar) - 1247.244094488) < 1e-6, '330 mm = 1247,24 px');
  /* Ukuran stiker dalam px: 6 cm = 226,77 px, 3 cm = 113,39 px */
  assert.ok(Math.abs(mmKePx(60) - 226.7716535433) < 1e-6, '60 mm = 226,77 px');
  assert.ok(Math.abs(mmKePx(30) - 113.3858267717) < 1e-6, '30 mm = 113,39 px');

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
  const t = hitungTataLetak(60, 30, 1, 40, 20);
  assert.equal(t.kolom, 0);
  assert.equal(t.baris, 0);
  assert.equal(t.perLembar, 0);
  assert.ok(t.marginX >= 0, `marginX ${t.marginX} tidak boleh negatif`);
  assert.ok(t.marginY >= 0, `marginY ${t.marginY} tidak boleh negatif`);
  assert.equal(t.muat, false);
});
