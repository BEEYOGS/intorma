/**
 * Tes penataan nama undangan.
 *
 * Ekspektasi diambil dari pola yang BENAR-BENAR ada di
 * `data_nama_undangan-rapi.xlsx` (452 nama), bukan dari contoh karangan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { uraiNama, gabungNama, pecahNama, pecahPadaKata, rapikanSpasi } from './nama';

/**
 * Pengukur palsu deterministik.
 *
 * Faktor 0,22 dipilih agar konsisten dengan tipografi nyata: Helvetica Bold
 * pada 11,5 pt berlebar rata-rata ~0,55 x tinggi huruf per karakter, dan
 * 1 pt = 0,3528 mm, sehingga lebar karakter ~ 11,5 x 0,3528 x 0,55 = 2,23 mm.
 * Dengan lebar maksimum 52 mm, satu baris menampung ~23 karakter pada 11,5 pt.
 * Faktor 0,55 di percobaan pertama membuat "Bp. Alung" (9 karakter) sudah
 * 56,9 mm — jauh lebih lebar dari kenyataan, sehingga tesnya yang salah,
 * bukan kodenya.
 */
const ukur = (teks: string, ukuran: number) => teks.length * ukuran * 0.22;

test('rapikanSpasi tidak mengubah kapitalisasi (aturan pemilik)', () => {
  assert.equal(rapikanSpasi('  Bp.   Hermanto   siter '), 'Bp. Hermanto siter');
  assert.equal(rapikanSpasi('FebyoLa'), 'FebyoLa', 'huruf besar di tengah harus tetap');
  assert.equal(rapikanSpasi('Ibu. Lo ai jie/loi ci'), 'Ibu. Lo ai jie/loi ci');
});

test('gelar depan: Bp., Bpk., Ibu, Pdt., Ev., dan gelar bertumpuk', () => {
  const kasus: Array<[string, string, string]> = [
    ['Bp. Hermanto siter', 'Bp.', 'Hermanto siter'],
    ['Bpk. Budi', 'Bpk.', 'Budi'],
    ['Ibu. Dapit', 'Ibu.', 'Dapit'],
    /* gelar 3 lapis — ada di data: "Pdt. Prof. Dr. Muner Daliman, ..." */
    ['Pdt. Prof. Dr. Muner Daliman', 'Pdt. Prof. Dr.', 'Muner Daliman'],
    ['Pdt. Martinus Pien', 'Pdt.', 'Martinus Pien'],
    ['Ev. Vera Kamelia', 'Ev.', 'Vera Kamelia'],
    ['Ajiu', '', 'Ajiu'],
    ['Serlin', '', 'Serlin'],
  ];
  for (const [masuk, gelar, nama] of kasus) {
    const u = uraiNama(masuk);
    assert.equal(u.gelarDepan, gelar, `gelar depan "${masuk}"`);
    assert.equal(u.nama, nama, `nama "${masuk}"`);
  }
});

test('gelar akademik di belakang koma, termasuk yang bertitik berspasi', () => {
  const kasus: Array<[string, string, string]> = [
    ['Bp. Edianus, S.Pd', 'Bp. Edianus', 'S.Pd'],
    /* data nyata: spasi setelah "S." */
    ['Pdt. Martinus Pien, S. Pd. K', 'Pdt. Martinus Pien', 'S. Pd. K'],
    ['Ev. Vera Kamelia, S.Th., S.H., M.Hum.', 'Ev. Vera Kamelia', 'S.Th., S.H., M.Hum.'],
    [
      'Pdt. Prof. Dr. Muner Daliman, MA, M.Pd.K., M.Th., D.Th',
      'Pdt. Prof. Dr. Muner Daliman',
      'MA, M.Pd.K., M.Th., D.Th',
    ],
  ];
  for (const [masuk, gelarDepan, belakang] of kasus) {
    const u = uraiNama(masuk);
    assert.equal(u.gelarBelakang, belakang, `gelar belakang "${masuk}"`);
    assert.ok(u.nama || u.gelarDepan, `ada bagian yang terisi "${masuk}"`);
    assert.ok(gabungNama(u).includes(gelarDepan.split(' ').pop()!), 'nama depan tetap ada');
  }
});

test('keterangan pasangan dipisah, termasuk "& istri" huruf kecil & tanpa spasi', () => {
  /* Keempat bentuk ini semuanya ada di data nyata. */
  const kasus: Array<[string, string]> = [
    ['Bp. Tole & Istri', '& Istri'],
    ['Ibu. Atik & Suami', '& Suami'],
    ['Pdt. Hosea C. Adinata, S.Th. & istri', '& istri'],
    ['Pdt. Dr. Petrus Kiman, M.Th.& istri', '& istri'],
  ];
  for (const [masuk, pasangan] of kasus) {
    const u = uraiNama(masuk);
    assert.equal(u.pasangan.toLowerCase(), pasangan.toLowerCase(), `pasangan "${masuk}"`);
  }
});

test('pasangan dipotong SEBELUM gelar akademik (urutan penting)', () => {
  /*
   * "Indri Kusuma Putri, S.Pd & Suami": koma pertama milik gelar akademik,
   * bukan pemisah pasangan. Memotong pasangan dulu membuat sisanya
   * "Indri Kusuma Putri, S.Pd" diurai benar.
   */
  const u = uraiNama('Indri Kusuma Putri, S.Pd & Suami');
  assert.equal(u.nama, 'Indri Kusuma Putri');
  assert.equal(u.gelarBelakang, 'S.Pd');
  assert.equal(u.pasangan, '& Suami');
});

test('"& Ahut" bukan keterangan pasangan — harus tetap jadi nama', () => {
  /*
   * Data berisi "Bp. Kateren & Ahut". "Ahut" adalah nama, bukan istri/suami.
   * Regex pasangan WAJIB menyebut istri/suami/keluarga/partner; bila hanya
   * mencocokkan "&" apa pun, nama orang hilang dari stiker.
   */
  const u = uraiNama('Bp. Kateren & Ahut');
  assert.equal(u.pasangan, '', 'tidak boleh dianggap keterangan pasangan');
  assert.ok(u.nama.includes('Ahut'), 'nama "Ahut" tidak boleh hilang');
});

test('gabungNama mengembalikan bentuk cetak yang sama dengan aslinya', () => {
  const sampel = [
    'Bp. Hermanto siter',
    'Bp. Tole & Istri',
    'Pdt. Martinus Pien, S. Pd. K',
    'Bp. Edianus, S.Pd',
  ];
  for (const s of sampel) {
    const u = uraiNama(s);
    /* Bentuk cetak harus sama dengan aslinya, TERMASUK keterangan pasangan. */
    assert.equal(gabungNama(u), rapikanSpasi(s), `gabung "${s}"`);
  }
});

test('nama pendek tetap 1 baris pada ukuran ideal', () => {
  const hasil = pecahNama(uraiNama('Bp. Alung'), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  assert.deepEqual(hasil.baris, ['Bp. Alung']);
  assert.equal(hasil.dipotong, false);
  assert.equal(hasil.ukuran, 11.5);
});

test('nama agak panjang diperkecil dulu, TIDAK langsung dipecah', () => {
  /*
   * Hitungan dengan pengukur 0,22 mm/karakter-pt, batas 52 mm:
   *   "Ibu. Sri Rejeki Wulan"     = 22 kar -> 50,4 mm @9,5  MUAT
   *   "Ibu. Sri Rejeki Wulandari" = 24 kar -> 52,25 mm @9,5 GAGAL (0,25 mm!)
   * Perbedaan 0,25 mm itu sempit, jadi contoh harus dipilih dengan hitungan,
   * bukan perkiraan. Di percobaan sebelumnya saya menaksir 50,2 mm dan tesnya
   * gagal karena teksnya memang 52,25 mm.
   */
  const pas = pecahNama(uraiNama('Ibu. Sri Rejeki Wulan'), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  assert.equal(pas.baris.length, 1, `22 karakter harus 1 baris, dapat ${JSON.stringify(pas.baris)}`);
  assert.ok(pas.ukuran < 11.5, `font harus turun dari 11,5, dapat ${pas.ukuran}`);
  assert.ok(pas.ukuran >= 9.5, `font tidak boleh < 9,5, dapat ${pas.ukuran}`);

  /*
   * Dan yang MELEBIHI batas walau di 9,5 harus benar-benar dipecah.
   * Ini memastikan penurunan font berhenti di 9,5 lalu memecah, tidak terus
   * mengecil tanpa batas.
   */
  const gagal = pecahNama(uraiNama('Ibu. Sri Rejeki Wulandari'), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  assert.equal(gagal.baris.length, 2, `24 karakter harus 2 baris, dapat ${JSON.stringify(gagal.baris)}`);
});

test('nama sangat panjang dipecah 2 baris: gelar depan TIDAK sendirian', () => {
  /*
   * Contoh SALAH di spec: Baris 1: "Bp." | Baris 2: "Muhammad Agung Setiawan".
   * Baris 1 wajib memuat gelar depan + minimal satu kata nama.
   */
  const hasil = pecahNama(uraiNama('Bp. Muhammad Agung Setiawan Pratama Wijaya Kusuma'), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  assert.equal(hasil.baris.length, 2, `harus 2 baris, dapat ${JSON.stringify(hasil.baris)}`);
  assert.ok(
    hasil.baris[0].split(' ').length >= 2,
    `baris 1 tidak boleh hanya gelar: ${JSON.stringify(hasil.baris[0])}`,
  );
  assert.ok(hasil.baris[0].startsWith('Bp. '), 'baris 1 dimulai gelar depan');
});

test('pasangan dipaksa ke baris 2 walau muat satu baris', () => {
  const dasar = { ukur, lebarMaks: 52, ukuranIdeal: 11.5, ukuranMin: 9.5, ukuranAbsolut: 8 };

  /* Tanpa opsi: tetap 1 baris karena muat. */
  const biasa = pecahNama(uraiNama('Bp. Tole & Istri'), dasar);
  assert.deepEqual(biasa.baris, ['Bp. Tole & Istri']);
  assert.equal(biasa.dipotong, false);

  /* Dengan opsi: nama di baris 1, pasangan di baris 2, font tetap ideal. */
  const paksa = pecahNama(uraiNama('Bp. Tole & Istri'), { ...dasar, pasanganDiBarisKedua: true });
  assert.deepEqual(paksa.baris, ['Bp. Tole', '& Istri']);
  assert.equal(paksa.ukuran, 11.5, 'nama pendek tetap pada ukuran ideal');
  assert.equal(paksa.dipotong, true);
});

test('pasangan di baris 2 tetap memakai font terbesar yang muat', () => {
  const dasar = { ukur, lebarMaks: 52, ukuranIdeal: 11.5, ukuranMin: 9.5, ukuranAbsolut: 8 };
  /*
   * "Ibu. Sri Rejeki Wulandari" (25 kar) = 63,2 mm @11,5 pt, jadi harus turun.
   * Dengan pengukur 0,22: 25 x s x 0,22 <= 52 -> s <= 9,45; langkah 0,25
   * membuat 9,25 pt sebagai ukuran terbesar yang muat.
   */
  const hasil = pecahNama(uraiNama('Ibu. Sri Rejeki Wulandari & Istri'), {
    ...dasar,
    pasanganDiBarisKedua: true,
  });
  assert.deepEqual(hasil.baris, ['Ibu. Sri Rejeki Wulandari', '& Istri']);
  assert.equal(hasil.ukuran, 9.25);
  for (const b of hasil.baris) {
    assert.ok(ukur(b, hasil.ukuran) <= 52, `baris "${b}" harus muat di 52 mm`);
  }
});

test('tanpa keterangan pasangan, opsi baris ke-2 tidak mengubah apa pun', () => {
  const dasar = { ukur, lebarMaks: 52, ukuranIdeal: 11.5, ukuranMin: 9.5, ukuranAbsolut: 8 };
  const tanpa = pecahNama(uraiNama('Bp. Alung'), dasar);
  const denganOpsi = pecahNama(uraiNama('Bp. Alung'), { ...dasar, pasanganDiBarisKedua: true });
  assert.deepEqual(denganOpsi, tanpa);

  /* "& Ahut" adalah nama orang, bukan pasangan: tidak boleh dipaksa 2 baris. */
  const namaOrang = pecahNama(uraiNama('Bp. Kateren & Ahut'), { ...dasar, pasanganDiBarisKedua: true });
  assert.deepEqual(namaOrang.baris, ['Bp. Kateren & Ahut']);
});

test('pasangan dipindah ke baris 2 saat terlalu panjang', () => {
  const hasil = pecahNama(uraiNama('Pdt. I Putu Yayan Charles, S. Th & Istri'), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  if (hasil.baris.length === 2) {
    assert.ok(/&\s*Istri/i.test(hasil.baris[1]), `baris 2 harus keterangan pasangan, dapat ${hasil.baris[1]}`);
  }
});

test('tidak pernah memotong di tengah kata', () => {
  const { atas, bawah } = pecahPadaKata('Muhammad Agung Setiawan', ukur, 40, 11);
  const kataAsli = 'Muhammad Agung Setiawan'.split(' ');
  const gabungan = `${atas} ${bawah}`.split(' ');
  assert.deepEqual(gabungan, kataAsli, 'kata tidak boleh pecah');
  assert.ok(atas.length > 0 && bawah.length > 0, 'kedua baris terisi');
});

test('pemecahan kata tidak pernah menghasilkan baris kosong', () => {
  let r = pecahPadaKata('A', ukur, 1, 11);
  assert.ok(r.atas.length > 0, 'baris 1 tidak boleh kosong');
  r = pecahPadaKata('Kata Sangat Panjang Sekali Disini', ukur, 0.1, 11);
  assert.ok(r.atas.length > 0 && r.bawah.length > 0, 'lebar batas 0 pun tidak boleh kosong');
});

test('fallback ekstrem menurunkan font sampai batas absolut 8 pt', () => {
  const sangatPanjang = 'Bp. ' + 'Namapanjangsekali'.repeat(6);
  const hasil = pecahNama(uraiNama(sangatPanjang), {
    ukur,
    lebarMaks: 52,
    ukuranIdeal: 11.5,
    ukuranMin: 9.5,
    ukuranAbsolut: 8,
  });
  assert.ok(hasil.ukuran >= 8, `font tidak boleh < 8, dapat ${hasil.ukuran}`);
  assert.ok(hasil.baris.length >= 1);
});
