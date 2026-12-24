import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODUL_AMAN_MM,
  MODUL_MIN_MM,
  buatLembarQr,
  jumlahLembarQr,
  peringatanQr,
  ukuranQrTerlaluKecil,
  type DataQr,
} from './lembar-qr';
import { hitungTataLetak } from './geometry';
import { hitungQr } from './qr';

const tataLetak = hitungTataLetak();

function data(n: number): DataQr[] {
  return Array.from({ length: n }, (_, i) => ({
    isi: `https://in-torma.vercel.app/u/${String(i + 1).padStart(4, '0')}`,
    keterangan: `Tamu ${i + 1}`,
  }));
}

test('satu QR per data, jumlahnya tepat', () => {
  const d = data(10);
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, d);
  assert.equal(h.jumlah, 10);
  assert.equal(h.adaYangGagal, false);
  /* Satu grup <g> per QR. */
  assert.equal((h.svg.match(/<g transform="translate/g) ?? []).length, 10);
});

test('QR digambar SEBAGAI VEKTOR: path, bukan <image> atau data URI', () => {
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, data(4));
  assert.ok(!h.svg.includes('<image'), 'tidak boleh memakai <image> (bitmap)');
  assert.ok(!h.svg.includes('data:image/png'), 'tidak boleh memakai PNG data URI');
  assert.ok(!h.svg.includes('base64'), 'tidak boleh menyematkan base64');
  assert.ok((h.svg.match(/<path d="/g) ?? []).length >= 4, 'setiap QR harus punya <path>');
});

test('ukuran QR di lembar tidak melebihi kotak yang diminta', () => {
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0, zonaTenang: 4 }, data(3));
  /*
   * Sisi = (ukuran modul + 2*zona) * mm per modul. modulMm dibulatkan ke bawah,
   * jadi sisi pasti <= 20 mm.
   */
  for (const m of h.svg.matchAll(/<rect width="([\d.]+)" height="[\d.]+" fill="#ffffff"/g)) {
    const sisi = Number(m[1]);
    assert.ok(sisi > 0 && sisi <= 20 + 1e-9, `sisi QR ${sisi} mm melebihi kotak 20 mm`);
  }
  assert.ok(h.modulMm > 0, 'ukuran modul harus terisi');
});

test('QR TIDAK tumpang tindih antar sel (jarak grid diperhatikan)', () => {
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, data(tataLetak.kolom * 2));
  /* Ambil posisi grup. Posisi x harus berjarak >= lebar kotak (20 mm). */
  const xs = [...h.svg.matchAll(/<g transform="translate\(([\d.]+) [\d.]+\)"/g)].map((m) => Number(m[1]));
  const unik = [...new Set(xs)].sort((a, b) => a - b);
  for (let i = 1; i < unik.length; i++) {
    assert.ok(unik[i] - unik[i - 1] >= 20, `kolom QR ${unik[i - 1]} dan ${unik[i]} terlalu rapat`);
  }
  assert.ok(unik[0] >= tataLetak.marginX - 1e-6, 'QR tidak boleh keluar margin kiri');
});

test('lembar kedua memuat data berikutnya, bukan mengulang lembar pertama', () => {
  const d = data(tataLetak.perLembar + 5);
  const h1 = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, d);
  const h2 = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 1 }, d);
  assert.equal(h1.jumlah, tataLetak.perLembar, 'lembar 1 penuh');
  assert.equal(h2.jumlah, 5, 'lembar 2 berisi sisanya');
  assert.notEqual(h1.svg, h2.svg, 'lembar 2 tidak boleh identik dengan lembar 1');

  /* QR pertama lembar 2 harus berbeda dari QR pertama lembar 1. */
  const path1 = h1.svg.match(/<path d="[^"]{40}/)?.[0];
  const path2 = h2.svg.match(/<path d="[^"]{40}/)?.[0];
  assert.notEqual(path1, path2, 'isi QR lembar 2 harus berbeda');
});

test('isi terlalu panjang DILAPORKAN, tidak diam-diam hilang', () => {
  const d: DataQr[] = [
    { isi: 'normal' },
    { isi: 'X'.repeat(5000), keterangan: 'kepanjangan' },
    { isi: 'normal lagi' },
  ];
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, d);
  assert.equal(h.jumlah, 2, 'hanya yang muat digambar');
  assert.equal(h.adaYangGagal, true);
  assert.equal(h.gagal.length, 1);
  assert.equal(h.gagal[0].indeks, 1, 'indeks yang gagal harus tepat');
  assert.ok(h.gagal[0].pesan.length > 0, 'pesan galat harus bisa ditampilkan');
});

test('isi kosong dilewati tanpa menggambar QR kosong', () => {
  const d: DataQr[] = [{ isi: '' }, { isi: '   ' }, { isi: 'ada' }];
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, d);
  assert.equal(h.jumlah, 1, 'hanya satu QR berisi');
});

test('koreksi galat H menghasilkan QR lebih padat pada kotak yang sama', () => {
  const d = data(3);
  const m = buatLembarQr({ tataLetak, ukuranMm: 24, halaman: 0, koreksi: 'M' }, d);
  const h = buatLembarQr({ tataLetak, ukuranMm: 24, halaman: 0, koreksi: 'H' }, d);
  assert.ok(
    h.modulTerbesar >= m.modulTerbesar,
    `matriks H (${h.modulTerbesar}) harus >= M (${m.modulTerbesar}) untuk isi yang sama`,
  );
});

test('peringatan ukuran kecil memberi tahu pengguna, ukuran aman tidak', () => {
  assert.equal(peringatanQr(0.2), null === peringatanQr(0.2) ? null : peringatanQr(0.2));
  assert.ok(peringatanQr(0.2), 'modul 0,2 mm harus diperingatkan');
  assert.ok(peringatanQr(0.2)!.includes('gagal'), 'peringatan harus jelas akibatnya');
  assert.ok(peringatanQr(0.4), 'modul 0,4 mm masih diperingatkan (risiko)');
  assert.equal(peringatanQr(MODUL_AMAN_MM), null, 'modul aman tidak diperingatkan');
  assert.equal(peringatanQr(1.0), null);

  assert.equal(ukuranQrTerlaluKecil(0.29), true);
  assert.equal(ukuranQrTerlaluKecil(MODUL_MIN_MM), false);
});

test('jumlahLembarQr membulat ke ATAS (sisa data tetap dicetak)', () => {
  assert.equal(jumlahLembarQr(0, 85), 0);
  assert.equal(jumlahLembarQr(1, 85), 1);
  assert.equal(jumlahLembarQr(85, 85), 1);
  assert.equal(jumlahLembarQr(86, 85), 2, 'sisa 1 tetap harus jadi lembar');
  assert.equal(jumlahLembarQr(452, 85), 6);
  assert.equal(jumlahLembarQr(10, 0), 0, 'perLembar 0 tidak boleh bagi nol');
});

test('keterangan digambar di BAWAH QR, tidak menimpa QR', () => {
  const dipanggil: { teks: string; x: number; y: number; uk: number }[] = [];
  const h = buatLembarQr(
    {
      tataLetak,
      ukuranMm: 20,
      halaman: 0,
      ukuranKeteranganPt: 7,
      jarakKeteranganMm: 1.5,
      garisPotong: true,
      gambarKeterangan: (teks, x, y, uk) => {
        dipanggil.push({ teks, x, y, uk });
        return `<path d="M${x} ${y}h1" />`;
      },
    },
    data(2),
  );
  assert.equal(dipanggil.length, 2, 'keterangan dipanggil per QR');
  assert.equal(dipanggil[0].teks, 'Tamu 1');

  /* y keterangan harus di bawah QR (QR mulai di marginY + sisi). */
  const firstQrY = Number(h.svg.match(/<g transform="translate\([\d.]+ ([\d.]+)\)"/)![1]);
  const qr = hitungQr(data(2)[0].isi, { koreksi: 'M' });
  assert.ok(
    dipanggil[0].y > firstQrY,
    `keterangan y=${dipanggil[0].y} harus di bawah QR y=${firstQrY}`,
  );
  assert.ok(dipanggil[0].uk > 1.5 && dipanggil[0].uk < 4, '7 pt ≈ 2,5 mm');
});

test('tanpa font keterangan, QR tetap dibuat dan keterangan dilewati', () => {
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0, ukuranKeteranganPt: 7 }, data(3));
  assert.equal(h.jumlah, 3, 'QR tetap harus dibuat');
  assert.ok(!h.svg.includes('Tamu 1'), 'tanpa font, keterangan tidak digambar');
});

test('halaman HILANG ditolak keras, bukan menghasilkan lembar kosong', () => {
  /*
   * Kejadian nyata: skrip uji saya lupa mengisi `halaman`. `awal` menjadi NaN,
   * perulangan tidak berjalan, dan hasilnya lembar PUTIH dengan jumlah 0 tanpa
   * galat. Mencetak 6 lembar kertas kosong adalah kerugian yang jauh lebih
   * mahal daripada pesan galat. Jadi nilai hilang harus dilempar.
   */
  const opsiTanpaHalaman = { tataLetak, ukuranMm: 20 } as unknown as Parameters<typeof buatLembarQr>[0];
  assert.throws(() => buatLembarQr(opsiTanpaHalaman, data(3)), /halaman harus bilangan bulat/);

  assert.throws(
    () => buatLembarQr({ tataLetak, ukuranMm: 20, halaman: -1 }, data(3)),
    /halaman harus bilangan bulat/,
  );
  assert.throws(
    () => buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 1.5 }, data(3)),
    /halaman harus bilangan bulat/,
  );

  /* ukuranMm nol juga tidak boleh diam-diam menghasilkan QR tak terlihat. */
  assert.throws(() => buatLembarQr({ tataLetak, ukuranMm: 0, halaman: 0 }, data(3)), /ukuranMm harus/);
});

test('SVG lembar QR berukuran mm yang benar dan XML seimbang', () => {
  const h = buatLembarQr({ tataLetak, ukuranMm: 20, halaman: 0 }, data(5));
  const lbr = tataLetak.gridLebar + 2 * tataLetak.marginX;
  const tgi = tataLetak.gridTinggi + 2 * tataLetak.marginY;
  assert.ok(
    h.svg.includes(`width="${lbr}mm" height="${tgi}mm"`),
    `SVG harus ${lbr}x${tgi} mm, dapat ${h.svg.slice(0, 200)}`,
  );

  for (const tag of ['svg', 'g']) {
    const buka = (h.svg.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length;
    const tutup = (h.svg.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
    assert.equal(buka, tutup, `<${tag}> tidak seimbang: ${buka} buka, ${tutup} tutup`);
  }
  assert.ok(h.svg.includes('xmlns='), 'harus ada xmlns supaya bisa dibuka Corel');
});

test('QR yang DIGAMBAR tidak menumpuk: lebar nyata < lebar sel', () => {
  /*
   * MUTASI-M12 LOLOS dari tes jarak kolom yang lama, karena tes itu mengukur
   * jarak ANTAR-SEL (x0 + ...) yang dihitung dengan `opsi.ukuranMm` — nilai
   * yang DIMINTA, bukan lebar QR yang benar-benar digambar. Ketika mutasi
   * menghapus `sisi` dari posisi, QR menjadi lebih lebar dari sel dan
   * menumpuk, tetapi jarak sel tetap 20 mm sehingga tes lulus.
   *
   * Yang benar: ukur lebar kotak putih di dalam grup QR (satu-satunya sumber
   * ukuran nyata) dan pastikan ia <= jarak antar-sel.
   */
  const t = hitungTataLetak();
  const d = Array.from({ length: t.kolom * 2 }, (_, i) => ({ isi: `u/${i}` }));

  for (const ukuranMm of [12, 20, 30]) {
    const h = buatLembarQr({ tataLetak: t, ukuranMm, halaman: 0 }, d);
    /* Setiap grup QR diawali <rect width="S" height="S" fill="#ffffff"> */
    const lebar = [...h.svg.matchAll(/<g transform="translate\([\d.]+ [\d.]+\)">\s*<rect width="([\d.]+)"/g)].map(
      (m) => Number(m[1]),
    );
    assert.ok(lebar.length >= 2, 'harus ada beberapa QR');

    for (const s of lebar) {
      assert.ok(
        s <= ukuranMm + 1e-9,
        `QR digambar ${s} mm padahal kotaknya ${ukuranMm} mm — akan menumpuk`,
      );
    }

    /* Jarak kolom nyata = jarak antar grup; QR tidak boleh lebih lebar. */
    const xs = [
      ...new Set(
        [...h.svg.matchAll(/<g transform="translate\(([\d.]+) [\d.]+\)"/g)].map((m) => Number(m[1])),
      ),
    ].sort((a, b) => a - b);
    const jarakMin = xs.length > 1 ? Math.min(...xs.slice(1).map((x, i) => x - xs[i])) : Infinity;
    assert.ok(
      Math.max(...lebar) <= jarakMin + 1e-9,
      `lebar QR ${Math.max(...lebar)} mm melebihi jarak antar-kolom ${jarakMin} mm`,
    );
  }
});

test('jarakMm dihormati: kolom berikutnya digeser sebesar jarak yang diminta', () => {
  /*
   * MUTASI-Q1 (mengganti opsi.jarakMm dengan konstanta 1) LOLOS dari semua
   * tes lama karena semuanya memakai jarak bawaan 1 mm. Di sini jarak 6 mm
   * diminta: posisi kolom kedua harus bergeser 20 + 6, bukan 20 + 1.
   */
  const t = {
    kolom: 2,
    baris: 1,
    perLembar: 2,
    marginX: 5,
    marginY: 5,
    gridLebar: 2 * 20 + 6,
    gridTinggi: 20,
    sisaX: 0,
    sisaY: 0,
    muat: true,
  };
  const h = buatLembarQr(
    { tataLetak: t, ukuranMm: 20, halaman: 0, jarakMm: 6 },
    [{ isi: 'satu' }, { isi: 'dua' }],
  );
  assert.equal(h.jumlah, 2);

  const xs: number[] = [];
  for (const m of h.svg.matchAll(/<g transform="translate\(([\d.]+) [\d.]+/g)) {
    xs.push(Number(m[1]));
  }
  const unik = [...new Set(xs)].sort((a, b) => a - b);
  assert.equal(unik.length, 2, 'dua kolom');
  assert.ok(Math.abs(unik[1] - unik[0] - 26) < 0.01, 'selisih kolom harus 20 + 6 = 26 mm, didapat ' + (unik[1] - unik[0]));
});
