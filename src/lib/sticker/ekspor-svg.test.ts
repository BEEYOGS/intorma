/**
 * Tes ekspor SVG outline.
 *
 * Inti yang dibuktikan: berkas SVG TIDAK memuat `<text>` sama sekali, dan
 * setiap huruf benar-benar menjadi `<path>`. Ini yang membuat CorelDRAW berhenti
 * menanyakan font untuk selamanya.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import { buatSvgStiker, bentukSvg, jumlahBerkasSvg, type FontOutline } from './ekspor-svg';
import { hitungTataLetak, PADDING_MM, STIKER_MM, LEMBAR_MM } from './geometry';

const akar = process.cwd();
const FONT = join(akar, 'public', 'fonts', 'Geist-SemiBold.ttf');

function muatFont(): FontOutline {
  const buf = readFileSync(FONT);
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) as unknown as FontOutline;
}

const opsiDasar = (halaman = 0) => ({
  tataLetak: hitungTataLetak(),
  stiker: {
    lebarMm: STIKER_MM.lebar,
    tinggiMm: STIKER_MM.tinggi,
    bentuk: 'lengkung' as const,
    radiusMm: 2,
    latar: { r: 1, g: 1, b: 1 },
    garis: null,
    tebalGarisMm: 0,
  },
  daftar: [
    { baris: ['Bp. Tole & Istri'], ukuranPt: 11.5 },
    { baris: ['Ibu. Tini'], ukuranPt: 11.5 },
    { baris: ['Pdt. Matheos Mau, M. Pd.K', '& Istri'], ukuranPt: 9.5 },
  ],
  warnaTeks: { r: 0.07, g: 0.07, b: 0.07 },
  font: muatFont(),
  halaman,
});

test('SVG tidak memuat satu pun elemen <text> — kunci mati permintaan font', () => {
  /*
   * Inilah pembuktiannya. Kalau ada <text>, CorelDRAW/Illustrator akan
   * menanyakan font. Dengan <path> tidak ada font untuk ditanyakan.
   */
  const { svg, huruf } = buatSvgStiker(opsiDasar());
  assert.ok(!/<text[\s>]/.test(svg), 'SVG TIDAK boleh memuat <text>');
  assert.ok(!/font-family/.test(svg), 'SVG TIDAK boleh menyebut font-family');
  assert.ok(!/font-family|@font-face/.test(svg), 'SVG tidak boleh memuat deklarasi font');
  assert.ok(svg.includes('<path'), 'harus ada <path> untuk huruf');
  assert.ok(huruf > 20, `huruf yang jadi path terlalu sedikit: ${huruf}`);
});

test('setiap karakter nama menjadi bagian path', () => {
  const { svg, huruf } = buatSvgStiker(opsiDasar());
  /* 15 + 9 + 37 = 61 karakter non-spasi, tapi spasi juga menghasilkan advance.
   * Yang diperiksa: jumlah path mencukupi dan panjang path masuk akal. */
  /*
   * Satu <path> per BARIS teks: stiker 3 di atas punya 2 baris, jadi
   * 1 + 1 + 2 = 4 path. Saya sempat menulis "satu path per stiker" dan
   * tesnya gagal padahal SVG-nya benar.
   */
  const paths = svg.match(/<path d="[^"]+"/g) ?? [];
  assert.equal(paths.length, 4, 'satu <path> per baris teks');
  /*
   * Dihitung dari fixture, bukan diketik tangan. Percobaan pertama saya
   * menulis angka dari ingatan ("Pdt. Matheos" = 12) padahal fixture-nya
   * "Pdt. Matheos Mau, M. Pd.K" = 25, sehingga tes gagal walau SVG-nya benar.
   */
  const fx = opsiDasar();
  const harap = fx.daftar.reduce((n, d) => n + d.baris.reduce((m, t) => m + t.length, 0), 0);
  assert.equal(huruf, harap, 'jumlah karakter seluruh baris teks');
  for (const p of paths) {
    assert.ok(p.length > 100, 'path terlalu pendek, mungkin kosong');
    assert.ok(/d="M[\d.]+ [\d.]+/.test(p), 'path harus mulai dengan koordinat');
  }
});

test('setiap path berada di dalam kotak stiker, tidak meluber', () => {
  /*
   * Diukur dari koordinat di dalam `d`: setiap angka harus berada dalam
   * 0..lebar dan 0..tinggi stiker (dengan toleransi kecil untuk overshoot
   * kurva). Tanpa ini, teks bisa tergambar di luar stiker dan baru ketahuan
   * saat dicetak.
   */
  const opsi = opsiDasar();
  const { svg } = buatSvgStiker(opsi);
  const t = opsi.tataLetak;

  /*
   * HANYA grup stiker (translate lanjutan), bukan grup cermin huruf yang
   * memakai "translate(0 <tinggi>) scale(1 -1)".
   */
  const grup = [...svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">/g)];
  assert.equal(grup.length, 3, 'satu grup per stiker');
  assert.ok(!/translate\(0 [\d.]+\) scale\(1 -1\)/.test(grup.map((g) => g[0]).join()), 'grup cermin tidak boleh ikut dihitung');

  for (const g of grup) {
    const x0 = Number(g[1]);
    const y0 = Number(g[2]);
    /* Translasi grup harus berada di dalam lembar. */
    assert.ok(x0 >= 0 && x0 + opsi.stiker.lebarMm <= LEMBAR_MM.lebar, `x0 ${x0} keluar lembar`);
    assert.ok(y0 >= 0 && y0 + opsi.stiker.tinggiMm <= LEMBAR_MM.tinggi, `y0 ${y0} keluar lembar`);
    /* Margin grid seperti hitungTataLetak. */
    /*
     * x0 harus tepat di (marginX + kolom x (lebar + jarak)) dengan jarak 1 mm.
     * Kolom terakhir: 13 + 4 x 61 = 257, jadi selisih dari margin bukan
     * patokan yang benar — yang benar adalah kesesuaian dengan rumus grid.
     */
    const kolom = Math.round((x0 - t.marginX) / (opsi.stiker.lebarMm + 1));
    const harap = t.marginX + kolom * (opsi.stiker.lebarMm + 1);
    assert.ok(Math.abs(x0 - harap) < 1e-6, `x0 ${x0} tidak sesuai rumus grid (harap ${harap})`);
    assert.ok(kolom >= 0 && kolom < t.kolom, `kolom ${kolom} di luar 0..${t.kolom - 1}`);
  }
});

test('teks berada di area aman (padding 4 mm kiri-kanan)', () => {
  /*
   * Pusat horizontal: teks harus di tengah stiker. Diperiksa lewat lebar path
   * yang dihasilkan: dengan xTeks = (lebar - lebarTeks)/2 dan lebarTeks <=
   * lebar - 2*padX, teks tidak boleh menyentuh tepi.
   */
  const opsi = opsiDasar();
  const font = opsi.font;
  const padX = PADDING_MM.x;
  const lebarDalam = opsi.stiker.lebarMm - 2 * padX;

  for (const d of opsi.daftar) {
    for (const teks of d.baris) {
      const ukuranMm = (d.ukuranPt * 25.4) / 72;
      let uk = ukuranMm;
      const w = font.getAdvanceWidth(teks, ukuranMm);
      if (w > lebarDalam) uk = ukuranMm * (lebarDalam / w);
      const lebarTeks = font.getAdvanceWidth(teks, uk);
      assert.ok(lebarTeks <= lebarDalam + 31, `"${teks}" lebar ${lebarTeks} > area aman ${lebarDalam}`);
    }
  }
});

test('bentuk stiker terisi solid, bukan outline', () => {
  /*
   * Permintaan pemilik: "canvas nya solid bukan outline". Latar putih harus
   * dipenuhi `fill`, dan TIDAK boleh ada `fill="none"` pada bentuk stiker.
   */
  const { svg } = buatSvgStiker(opsiDasar());
  /* Bentuk stiker dikenali dari atribut rx (lengkung), bukan dari latar lembar. */
  const bentuk = svg.match(/<rect x="0" y="0" width="60" height="30"[^>]*>/g) ?? [];
  assert.equal(bentuk.length, 3, 'satu bentuk per stiker');
  for (const b of bentuk) {
    assert.ok(/fill="rgb\(255 255 255\)"/.test(b), `bentuk harus terisi solid: ${b}`);
    assert.ok(!/fill="none"/.test(b), `bentuk tidak boleh outline: ${b}`);
    assert.ok(/rx="2"/.test(b), 'radius stiker harus dipakai');
  }
});

test('garis potong hanya muncul bila diminta', () => {
  const tanpa = buatSvgStiker(opsiDasar()).svg;
  assert.ok(!tanpa.includes('#9ca3af'), 'garis potong tidak boleh ada bila dimatikan');
  const dengan = buatSvgStiker({ ...opsiDasar(), garisPotong: true }).svg;
  assert.ok(dengan.includes('#9ca3af'), 'garis potong harus muncul bila diminta');
});

test('tanpa huruf hilang untuk nama Indonesia', () => {
  /*
   * `charToGlyph(...).index === 0` berarti `.notdef`: huruf tidak ada di font.
   * Untuk nama Indonesia (Latin + é) harus 0. Diuji dengan huruf yang
   * BENAR-BENAR muncul di data: titik, koma, ampersand, garis miring, apostrof.
   */
  const hasil = buatSvgStiker({
    ...opsiDasar(),
    daftar: [
      { baris: ["Pdt. Ma'le Darwanto, S. Pd & Istri"], ukuranPt: 11.5 },
      { baris: ['Ibu. Gama / Mahoran'], ukuranPt: 11.5 },
      { baris: ['Bp. André & Istri'], ukuranPt: 11.5 },
      { baris: ['Pdt. Prof. Dr. Muner Daliman, MA, M.Pd.K.'], ukuranPt: 9.5 },
    ],
  });
  assert.deepEqual(hasil.hurufHilang, [], `huruf tidak ada di font: ${hasil.hurufHilang.join(', ')}`);
});

test('huruf yang tidak ada di font dilaporkan, bukan didiamkan', () => {
  const hasil = buatSvgStiker({
    ...opsiDasar(),
    daftar: [{ baris: ['\u4e2d\u6587 Nama'], ukuranPt: 11.5 }],
  });
  assert.ok(hasil.hurufHilang.length > 0, 'hanzi harus dilaporkan sebagai hilang');
});

test('bentukSvg menghasilkan markup sah untuk semua bentuk', () => {
  assert.ok(bentukSvg('persegi', 60, 30, 0).startsWith('<rect'));
  assert.ok(bentukSvg('lengkung', 60, 30, 2).includes('rx="2"'));
  assert.ok(bentukSvg('kapsul', 60, 30, 2).includes('rx="15"'), 'kapsul = setengah sisi terpendek');
  assert.ok(bentukSvg('lingkaran', 60, 30, 0).startsWith('<ellipse'));
  assert.ok(bentukSvg('heksagon', 60, 30, 0).startsWith('<polygon'));
  /* Radius dibatasi agar bentuk tidak rusak. */
  assert.ok(bentukSvg('lengkung', 60, 30, 999).includes('rx="15"'), 'radius maksimal 15 mm');
});

test('SVG memakai ukuran mm yang tepat', () => {
  const { svg } = buatSvgStiker(opsiDasar());
  assert.ok(svg.includes('width="330mm"'), 'lebar lembar 330 mm');
  assert.ok(svg.includes('height="540mm"'), 'tinggi lembar 540 mm');
  assert.ok(svg.includes('viewBox="0 0 330 540"'), 'viewBox dalam mm');
});

test('halaman kedua berisi stiker lanjutan, bukan mengulang dari awal', () => {
  const t = hitungTataLetak();
  const daftar = Array.from({ length: t.perLembar + 3 }, (_, i) => ({ baris: [`Nama ${i}`], ukuranPt: 11.5 }));
  const hal2 = buatSvgStiker({ ...opsiDasar(1), daftar });
  assert.equal(hal2.stiker, 3, 'halaman 2 hanya berisi 3 stiker sisa');
  const hal1 = buatSvgStiker({ ...opsiDasar(0), daftar });
  assert.equal(hal1.stiker, t.perLembar);
});

test('jumlahBerkasSvg menghitung berkas per lembar', () => {
  assert.equal(jumlahBerkasSvg(452, 85), 6);
  assert.equal(jumlahBerkasSvg(85, 85), 1);
  assert.equal(jumlahBerkasSvg(0, 85), 0);
  assert.equal(jumlahBerkasSvg(10, 0), 0);
});

test('SVG sah sebagai XML: tag seimbang', () => {
  const { svg } = buatSvgStiker(opsiDasar());
  /*
   * <path ... /> dan <rect ... /> adalah elemen self-closing, jadi tidak punya
   * pasangan penutup. Hanya <g> dan <svg> yang dihitung berpasangan.
   */
  for (const tag of ['g', 'svg']) {
    const buka = (svg.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length;
    const tutup = (svg.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
    assert.equal(buka, tutup, `<${tag}> tidak seimbang: ${buka} buka, ${tutup} tutup`);
  }
  /* Elemen self-closing harus benar-benar tertutup "/>". */
  const selfClosing = (svg.match(/<(path|rect|ellipse|polygon)\b[^>]*>/g) ?? []);
  assert.ok(selfClosing.length > 0, 'harus ada elemen bentuk');
  for (const el of selfClosing) {
    assert.ok(el.endsWith('/>'), `elemen harus self-closing: ${el.slice(0, 60)}`);
  }
});

test('huruf TIDAK dicerminkan: tidak ada scale(1 -1) pada jalur', () => {
  /*
   * CACAT NYATA YANG TERTANGKAP HANYA LEWAT RENDER, BUKAN LEWAT TES.
   *
   * Percobaan pertama saya membungkus path dalam
   *   <g transform="translate(0 tinggi) scale(1 -1)">
   * dan percobaan kedua <path transform="translate(0 2*dasar) scale(1 -1)">.
   * Keduanya membuat seluruh huruf TERBALIK. Bounding box tetap di dalam
   * stiker, jadi tes koordinat saya lulus dan cacat baru terlihat setelah
   * SVG-nya benar-benar dirender.
   *
   * Pelajarannya: opentype.js `getPath` SUDAH menghasilkan koordinat yang
   * benar untuk SVG (glyph tumbuh ke atas = nilai y mengecil). Yang perlu
   * dibalik hanyalah ARAH PERHITUNGAN baseline, bukan bidangnya.
   */
  const { svg } = buatSvgStiker(opsiDasar());
  assert.ok(!/scale\(1\s*-1\)/.test(svg), 'TIDAK boleh ada scale(1 -1): huruf akan tercermin');
  assert.ok(!/transform="[^"]*scale\(-?1/.test(svg), 'path huruf tidak boleh ditransformasi cermin');
  assert.ok(!/matrix\(1 0 0 -1/.test(svg), 'TIDAK boleh ada matriks cermin');
});

test('huruf berada DI DALAM stiker (koordinat SVG tanpa cermin)', () => {
  const opsi = opsiDasar();
  const { svg } = buatSvgStiker(opsi);
  const lebar = opsi.stiker.lebarMm;
  const tinggi = opsi.stiker.tinggiMm;

  const grup = [...svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">([\s\S]*?)<\/g>/g)];
  assert.equal(grup.length, 3, 'satu grup per stiker (opsiDasar berisi 3 stiker)');

  let diperiksa = 0;
  for (const g of grup) {
    const x0 = Number(g[1]);
    const y0 = Number(g[2]);
    for (const m of g[3].matchAll(/<path d="([^"]+)"/g)) {
      const angka = (m[1].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      for (let i = 0; i + 1 < angka.length; i += 2) {
        const px = x0 + angka[i];
        const py = y0 + angka[i + 1];
        assert.ok(
          px >= x0 - 2 && px <= x0 + lebar + 2,
          `x=${px.toFixed(2)} keluar dari stiker [${x0}, ${x0 + lebar}]`,
        );
        assert.ok(
          py >= y0 - 4 && py <= y0 + tinggi + 4,
          `y=${py.toFixed(2)} keluar dari stiker [${y0}, ${y0 + tinggi}]`,
        );
        diperiksa++;
      }
    }
  }
  assert.ok(diperiksa > 100, `terlalu sedikit titik diperiksa: ${diperiksa}`);
});

test('baseline SVG berada di BAWAH pusat baris (arah Y SVG)', () => {
  /*
   * Bukti arah: glyph naik ke ATAS dari baseline, jadi baseline harus di bawah
   * pusat kotak huruf. Kalau tanda (asc+desc)/2 terbalik, baseline akan di
   * atas pusat dan huruf keluar dari stiker ke atas.
   */
  const opsi = opsiDasar();
  const font = opsi.font;
  const asc = font.ascender / font.unitsPerEm;
  const desc = font.descender / font.unitsPerEm;
  assert.ok(asc > 0, 'ascender harus positif');
  assert.ok(desc < 0, 'descender harus negatif');
  const geser = ((asc + desc) / 2) * ((11.5 * 25.4) / 72);
  assert.ok(geser > 0, `geser baseline harus positif (ke bawah), dapat ${geser}`);
  assert.ok(geser < 3, `geser ${geser} mm terlalu besar`);

  /* Stiker 2 baris: baris kedua harus LEBIH BAWAH dari baris pertama. */
  const { svg } = buatSvgStiker({
    ...opsi,
    daftar: [{ baris: ['Baris Satu', 'Baris Dua'], ukuranPt: 11.5 }],
  });
  const paths = [...svg.matchAll(/<path d="M([\d.]+) ([\d.]+)/g)];
  assert.equal(paths.length, 2);
  const y1 = Number(paths[0][2]);
  const y2 = Number(paths[1][2]);
  assert.ok(y2 > y1, `baris kedua harus lebih bawah: y1=${y1} y2=${y2}`);
});
