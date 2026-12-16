import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bisaJadiQr,
  hitungQr,
  jumlahModulGelap,
  modulPerMm,
  qrKePathSvg,
  sisiModul,
} from './qr';

test('QR menghasilkan matriks persegi dengan finder pattern di tiga sudut', () => {
  const qr = hitungQr('https://in-torma.vercel.app/kartu/ABC123');
  assert.equal(qr.modul.length, qr.ukuran, 'matriks harus persegi');
  assert.ok(qr.koreksi === 'M', 'koreksi default M');
  assert.ok(qr.ukuran >= 21, `ukuran minimal versi 1 = 21, dapat ${qr.ukuran}`);
  assert.ok(qr.versi >= 1 && qr.versi <= 40);

  /*
   * Finder pattern QR selalu 7x7 dengan pola 1-0-1-0-1 di baris pertama:
   * modul gelap, 5 modul... sebenarnya pola tepatnya:
   *   baris 0: 1111111 (7 gelap)
   *   baris 1: 1000001
   *   baris 2: 1011101
   * Ini bagian dari standar QR, bukan perkiraan saya.
   */
  const atas: boolean[] = [];
  for (let x = 0; x < 7; x++) atas.push(qr.modul[0][x]);
  assert.deepEqual(atas, Array(7).fill(true), 'baris atas finder kiri-atas harus 7 modul gelap');

  const baris2: boolean[] = [];
  for (let x = 0; x < 7; x++) baris2.push(qr.modul[2][x]);
  assert.deepEqual(baris2, [true, false, true, true, true, false, true], 'pola finder 1011101');

  /* Finder juga ada di kanan-atas dan kiri-bawah. */
  assert.equal(qr.modul[0][qr.ukuran - 1], true, 'finder kanan-atas');
  assert.equal(qr.modul[qr.ukuran - 1][0], true, 'finder kiri-bawah');
});

test('teks berbeda menghasilkan QR berbeda; teks sama menghasilkan QR sama', () => {
  const a = hitungQr('Bp. Tole & Istri');
  const b = hitungQr('Ibu. Tini');
  assert.notDeepEqual(a.modul, b.modul, 'QR dua nama berbeda tidak boleh identik');

  const a2 = hitungQr('Bp. Tole & Istri');
  assert.deepEqual(a.modul, a2.modul, 'QR deterministik untuk teks yang sama');
});

test('koreksi galat lebih tinggi -> matriks lebih besar (butuh ruang lebih)', () => {
  const teks = 'https://in-torma.vercel.app/undangan/abcdef123456';
  const l = hitungQr(teks, { koreksi: 'L' });
  const h = hitungQr(teks, { koreksi: 'H' });
  assert.ok(
    h.ukuran > l.ukuran,
    `koreksi H harus lebih besar dari L: H=${h.ukuran}, L=${l.ukuran}`,
  );
});

test('QR yang tidak mungkin (teks kepanjangan) MELEMPAR, bukan diam-diam kosong', () => {
  /* Versi 40 koreksi H hanya muat ±1.200 byte; 5.000 karakter pasti gagal. */
  const terlaluPanjang = 'X'.repeat(5000);
  assert.throws(() => hitungQr(terlaluPanjang), /too|long|big|capacity|code length/i);
  assert.equal(bisaJadiQr(terlaluPanjang), false);
  assert.equal(bisaJadiQr('Nama biasa'), true);
});

test('jumlahModulGelap wajar (QR nyata mengisi sekitar 40-60% modul)', () => {
  const qr = hitungQr('https://in-torma.vercel.app');
  const gelap = jumlahModulGelap(qr);
  const total = qr.ukuran * qr.ukuran;
  const rasio = gelap / total;
  assert.ok(rasio > 0.3 && rasio < 0.7, `rasio modul gelap ${rasio.toFixed(2)} tidak wajar`);
});

test('zona tenang menambah sisi sesuai standar QR', () => {
  const qr = hitungQr('tes');
  assert.equal(sisiModul(qr, 0), qr.ukuran);
  assert.equal(sisiModul(qr, 4), qr.ukuran + 8);
  assert.equal(sisiModul(qr), qr.ukuran + 8, 'default zona tenang 4 modul');
});

test('modulPerMm membulatkan KE BAWAH supaya QR tidak melebihi kotak', () => {
  const qr = hitungQr('tes');
  const kotak = 20;
  const mm = modulPerMm(qr, kotak);
  const dipakai = mm * sisiModul(qr);
  assert.ok(dipakai <= kotak, `QR ${dipakai} mm tidak boleh melebihi kotak ${kotak} mm`);
  assert.ok(kotak - dipakai < sisiModul(qr) * 0.1, 'pembulatan tidak boleh boros ruang');
  assert.ok(mm >= 0.1, `modul ${mm} mm terlalu kecil`);
});

test('QR sebagai SATU path: tidak ada <rect>, tidak ada bitmap', () => {
  const qr = hitungQr('https://in-torma.vercel.app');
  const d = qrKePathSvg(qr, { x: 10, y: 20, modulMm: 0.4 });
  const gelap = jumlahModulGelap(qr);

  assert.ok(d.startsWith('M'), 'path harus diawali M');
  assert.ok(d.endsWith('z'), 'setiap kotak ditutup z');
  assert.ok(!d.includes('<rect'), 'tidak boleh memakai <rect> per modul');
  assert.ok(!/NaN|undefined|Infinity/.test(d), 'path tidak boleh memuat nilai rusak');

  /*
   * Hitung perintah: satu kotak per RUN modul berurutan dalam satu baris,
   * bukan per modul.
   *
   * JEBAKAN: versi pertama tes ini hanya memeriksa "kotak <= gelap", dan
   * MUTASI-M10 (mematikan penggabungan run) LOLOS karena satu kotak per modul
   * juga memenuhi kotak <= gelap. Untuk benar-benar membuktikan penggabungan,
   * hitung sendiri jumlah run dari matriksnya dan cocokkan persis.
   */
  let runHarap = 0;
  for (let y = 0; y < qr.ukuran; y++) {
    let sebelumnya = false;
    for (let x = 0; x < qr.ukuran; x++) {
      /* Nama `gelapModul`, BUKAN `gelap`: `gelap` di lingkup luar sudah dipakai
         untuk jumlah modul gelap, dan menutupinya membuat `kotak < gelap`
         membandingkan dengan `undefined` (selalu gagal). */
      const gelapModul = qr.modul[y][x];
      if (gelapModul && !sebelumnya) runHarap++;
      sebelumnya = gelapModul;
    }
  }
  const kotak = (d.match(/z/g) ?? []).length;
  assert.equal(kotak, runHarap, `harus tepat satu kotak per run (${runHarap} run)`);
  assert.ok(kotak < gelap, `run (${kotak}) harus LEBIH SEDIKIT dari modul gelap (${gelap})`);
});

test('QR path memakai satuan mm yang diberikan, bukan piksel', () => {
  const qr = hitungQr('tes');
  const zona = 4;
  const modulMm = 0.5;
  const d = qrKePathSvg(qr, { x: 5, y: 7, modulMm });

  /*
   * Modul kiri-atas finder berada di indeks (0,0) matriks, tetapi karena zona
   * tenang 4 modul, kotak pertamanya harus mulai di x + 4*0.5 = 7 dan
   * y + 4*0.5 = 9.
   */
  const m = d.match(/^M([\d.]+) ([\d.]+)/);
  assert.ok(m, 'path harus diawali koordinat');
  const x0 = Number(m[1]);
  const y0 = Number(m[2]);
  assert.ok(x0 >= 5 + zona * modulMm - 0.001, `x ${x0} harus >= ${5 + zona * modulMm}`);
  assert.ok(y0 >= 7 + zona * modulMm - 0.001, `y ${y0} harus >= ${7 + zona * modulMm}`);

  /*
   * Seluruh path harus berada di dalam kotak.
   *
   * JEBAKAN: path memakai perintah RELATIF — "h" adalah lebar, "v" adalah
   * tinggi, dan "-w" pada hanyalah langkah balik. Percobaan pertama saya
   * mengambil SEMUA angka lalu menganggapnya koordinat x, sehingga nilai
   * negatif seperti -3.5 membuat tes gagal padahal path-nya benar.
   *
   * Yang absolut hanya angka setelah perintah "M". Yang perlu diperiksa:
   * x setiap "M" <= x + sisi QR, dan x + lebar run <= x + sisi QR.
   */
  const sisi = (qr.ukuran + zona * 2) * modulMm;
  const perintah = [...d.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)v/g)];
  assert.equal(perintah.length, (d.match(/z/g) ?? []).length, 'setiap kotak diawali M dan diakhiri z');
  for (const c of perintah) {
    const mx = Number(c[1]);
    const my = Number(c[2]);
    const mw = Number(c[3]);
    assert.ok(mx >= 5, `M x=${mx} harus >= 5`);
    assert.ok(mx + mw <= 5 + sisi + 0.001, `M x+w=${mx + mw} melebihi ${5 + sisi}`);
    assert.ok(my >= 7 && my <= 7 + sisi + 0.001, `M y=${my} harus di dalam 7..${7 + sisi}`);
  }
});

test('teks Unicode (Nama bergelar, huruf beraksen) tetap menghasilkan QR valid', () => {
  const qr = hitungQr('Bp. André & Istri — Undangan Gereja');
  assert.ok(qr.ukuran >= 21);
  assert.ok(jumlahModulGelap(qr) > 100);
});
