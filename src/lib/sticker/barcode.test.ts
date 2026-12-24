import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODUL_BARCODE_AMAN_MM,
  MODUL_BARCODE_MIN_MM,
  barcodeKePathSvg,
  bisaCode128,
  kodekanCode128,
  lebarBarcodeMm,
  peringatanBarcode,
} from './barcode';

test('Code 128 set B: teks biasa menghasilkan modul yang diawali bar', () => {
  const h = kodekanCode128('INTORMA-01');
  assert.equal(h.set, 'B');
  assert.ok(h.modul.length > 0);
  assert.equal(h.modul[0].bar, true, 'barcode harus diawali BAR, bukan spasi');
  /* Elemen bar dan spasi harus bergantian sempurna. */
  for (let i = 1; i < h.modul.length; i++) {
    assert.notEqual(h.modul[i].bar, h.modul[i - 1].bar, `elemen ${i} tidak bergantian`);
  }
  assert.ok(h.totalModul > 100);
});

test('Setiap simbol Code 128 memiliki 11 modul (kecuali Stop = 13)', () => {
  /*
   * Fakta standar ISO/IEC 15417: setiap simbol berbobot 11 modul (6 elemen),
   * dan simbol Stop panjangnya 13 modul (7 elemen). Ini mengunci tabel POLA
   * supaya satu digit yang salah ketik langsung ketahuan.
   */
  for (const teks of ['A', 'AB', 'INTORMA', 'Bp. Tole & Istri', '12345678']) {
    const h = kodekanCode128(teks);
    const elemen = h.modul.length;
    /* Semua simbol selain stop = 6 elemen; stop = 7 elemen. */
    const tanpaStop = elemen - 7;
    assert.equal(tanpaStop % 6, 0, `jumlah elemen ${elemen} tidak kelipatan 6 untuk "${teks}"`);
    const jumlahSimbol = tanpaStop / 6;
    assert.ok(jumlahSimbol >= 3, 'minimal start + data + checksum');
  }
});

test('Start, checksum, dan Stop: teks 1 karakter tetap valid dan bisa dipindai', () => {
  const h = kodekanCode128('A');
  /* 'A' = ASCII 65 -> nilai 33. Start B = 104. Checksum = (104 + 33*1) % 103 = 34. */
  assert.equal(h.totalModul, 11 * 3 + 13, 'start(11) + A(11) + checksum(11) + stop(13)');
});

test('Set C dipilih untuk digit genap >= 4, sehingga jauh lebih pendek', () => {
  const panjangB = kodekanCode128('12345678');
  /* 8 digit genap -> set C: 4 simbol data. */
  assert.equal(panjangB.set, 'C');
  /* Set C: start(11) + 4 data(44) + checksum(11) + stop(13) = 79 modul. */
  assert.equal(panjangB.totalModul, 79);

  /* 3 digit (ganjil) -> set B: start + 3 + checksum + stop. */
  const ganjil = kodekanCode128('123');
  assert.equal(ganjil.set, 'B');
  assert.equal(ganjil.totalModul, 11 * 5 + 13);

  /* Set C harus lebih pendek untuk digit panjang. */
  const panjang = '12345678901234567890';
  const c = kodekanCode128(panjang);
  assert.equal(c.set, 'C');
  assert.ok(c.totalModul < 11 * (panjang.length + 3) + 13, 'set C harus lebih pendek dari set B');
});

test('teks dengan karakter di luar ASCII 32..126 DITOLAK jelas', () => {
  assert.throws(() => kodekanCode128('café'), /tidak bisa dikodekan/);
  assert.throws(() => kodekanCode128('日本語'), /tidak bisa dikodekan/);
  assert.throws(() => kodekanCode128('tab\there'), /tidak bisa dikodekan/);
  assert.equal(bisaCode128('café'), false);
  assert.equal(bisaCode128('INTORMA 001'), true);
});

test('teks kosong ditolak: barcode tanpa isi tidak ada gunanya', () => {
  assert.throws(() => kodekanCode128(''), /tidak bisa dikodekan/);
  assert.equal(bisaCode128(''), false);
});

test('lebar barcode berskala linier dengan lebar modul', () => {
  const h = kodekanCode128('INTORMA-01');
  assert.equal(lebarBarcodeMm(h, 1), h.totalModul);
  assert.equal(lebarBarcodeMm(h, 0.5), h.totalModul * 0.5);
  assert.ok(lebarBarcodeMm(h, 0.3) > 0);
});

test('path SVG: SATU jalur koordinat relatif, tidak ada <rect>, tidak ada NaN', () => {
  const h = kodekanCode128('ABC-123');
  const d = barcodeKePathSvg(h, { x: 10, y: 20, lebarModulMm: 0.3, tinggiMm: 12 });

  assert.ok(d.startsWith('M'), 'path harus diawali M');
  assert.ok(d.endsWith('z'), 'setiap kotak ditutup z');
  assert.ok(!d.includes('<rect'), 'tidak boleh memakai <rect>');
  assert.ok(!/NaN|undefined|Infinity/.test(d), 'path tidak boleh memuat nilai rusak');

  /* Jumlah kotak = jumlah bar. */
  const bar = h.modul.filter((m) => m.bar).length;
  assert.equal((d.match(/z/g) ?? []).length, bar, 'satu kotak per bar');
});

test('path SVG mulai pada x dan y yang diberikan, dan tingginya tepat', () => {
  const h = kodekanCode128('TEST');
  const d = barcodeKePathSvg(h, { x: 7.5, y: 11, lebarModulMm: 0.5, tinggiMm: 9 });
  const m = d.match(/^M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)/);
  assert.ok(m, 'path harus diawali M x y h w v h');
  assert.equal(Number(m[1]), 7.5, 'x awal harus 7.5');
  assert.equal(Number(m[2]), 11, 'y awal harus 11');
  assert.equal(Number(m[3]), 1, 'bar pertama Start B (pola 211214) = 2 modul x 0.5 mm');
  assert.equal(Number(m[4]), 9, 'tinggi bar = tinggiMm');
});

test('peringatan lebar modul memberi tahu batas cetak, aman tidak dilewati', () => {
  assert.ok(peringatanBarcode(0.2), '0,2 mm harus diperingatkan');
  assert.ok(peringatanBarcode(0.2)!.includes('menyatu'), 'peringatan menyebut akibatnya');
  assert.ok(peringatanBarcode(0.3), '0,3 mm masih berisiko');
  assert.equal(peringatanBarcode(MODUL_BARCODE_AMAN_MM), null);
  assert.equal(peringatanBarcode(0.5), null);
  assert.equal(MODUL_BARCODE_MIN_MM, 0.25);
});

test('barcode tidak bergantung pada lebar tinggi yang dipakai bobot modul', () => {
  /*
   * Tinggi bar tidak boleh mengubah jumlah modul atau lebar: kalau mengubah,
   * itu tanda koordinat dan bobot bercampur.
   */
  const h = kodekanCode128('KODE-2026');
  const a = barcodeKePathSvg(h, { x: 0, y: 0, lebarModulMm: 0.3, tinggiMm: 5 });
  const b = barcodeKePathSvg(h, { x: 0, y: 0, lebarModulMm: 0.3, tinggiMm: 40 });
  assert.equal((a.match(/z/g) ?? []).length, (b.match(/z/g) ?? []).length, 'jumlah bar sama');
  assert.equal(h.totalModul, kodekanCode128('KODE-2026').totalModul);
});

test('checksum Code 128 dihitung dengan bobot posisi mulai 1 (bukan 0)', () => {
  /*
   * MUTASI-O1 (menggeser bobot posisi menjadi i-1) LOLOS dari seluruh tes
   * awal: semuanya hanya memeriksa STRUKTUR (jumlah elemen, bar-spasi
   * bergantian, Stop di akhir), tidak ada yang memeriksa NILAI CHECKSUM.
   * Padahal checksum salah = barcode TIDAK TERBACA pemindai.
   *
   * Dihitung tangan untuk "A" (nilai 33, Start B 104):
   *   checksum = (104 + 33*1) mod 103 = 137 mod 103 = 34
   * Simbol ke-4 dari 4 adalah checksum. Ambil 6 elemen ke-3 (indeks 12..17)
   * lalu cocokkan dengan POLA[34] = '122231'.
   */
  const h = kodekanCode128('A');
  assert.equal(h.modul.length, 6 + 6 + 6 + 7, 'start(6) + data(6) + checksum(6) + stop(7) elemen');

  /* Nilai tiap simbol dibaca urut: 6 elemen = 1 simbol. */
  const pola: string[] = [];
  for (let i = 0; i + 6 <= h.modul.length - 7; i += 6) {
    pola.push(h.modul.slice(i, i + 6).map((m) => m.lebar).join(''));
  }
  assert.equal(pola.length, 3, 'star + 1 data + checksum');
  assert.equal(pola[0], '211214', 'pola Start B (104)');
  assert.equal(pola[1], '111323', 'pola nilai 33 = huruf A di set B');
  assert.equal(pola[2], '131123', 'pola checksum 34 untuk "A"');

  /* Satu contoh lebih panjang: "AB" (nilai 33, 34; Start 104).
     checksum = (104 + 33*1 + 34*2) mod 103 = 205 mod 103 = 102 -> POLA[102] = '411131' */
  const ab = kodekanCode128('AB');
  const polaAb: string[] = [];
  for (let i = 0; i + 6 <= ab.modul.length - 7; i += 6) {
    polaAb.push(ab.modul.slice(i, i + 6).map((m) => m.lebar).join(''));
  }
  assert.equal(polaAb[1], '111323', 'nilai 33 = huruf A');
  assert.equal(polaAb[2], '131123', 'nilai 34 = huruf B');
  assert.equal(polaAb[3], '411131', 'checksum 102 untuk "AB" (pola 411131)');
});
