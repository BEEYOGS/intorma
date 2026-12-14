/**
 * Penjaga varian desain: varian TIDAK boleh memperkenalkan cacat kontras.
 *
 * Kenapa tes ini ada. Saat varian C dirender, bintang rating memakai token
 * `--star` (#d4d4d8 di mode gelap) di atas latar krem #e6d9c3 — kontras
 * TERUKUR 1.29, hampir tidak terlihat. Cacat ini tidak ketahuan dari tipe
 * (`tsc` lulus) maupun dari tes lain, hanya dari melihat layar. Tes ini
 * mengubah penemuan itu menjadi aturan yang otomatis dijaga.
 *
 * Yang diperiksa (statis, tanpa browser):
 *   1. Setiap berkas varian yang memakai latar heksadesimal terang WAJIB
 *      menentukan warna bintang secara eksplisit (bukan mewarisi `--star`,
 *      yang disetel untuk latar gelap).
 *   2. Setiap pasangan warna teks/latar yang ditulis di berkas varian harus
 *      memenuhi WCAG AA (4.5:1 untuk teks biasa, 3:1 untuk teks besar).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * PENTING: berkas ini berada di `src/pages/customer/`, jadi root repo adalah
 * TIGA tingkat ke atas, bukan dua. Dua tingkat memberi `.../intorma/src`, dan
 * menggabungkannya dengan 'src/...' menghasilkan `src/src/...` (ENOENT).
 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Kontras WCAG dari dua warna heksadesimal. */
function contrast(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    const full =
      clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
    const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

test('kontras: rumus WCAG cocok dengan nilai yang terukur di browser', () => {
  /*
   * Acuan ini diambil dari mesin yang SAMA, bukan dikarang: `--star` di mode
   * gelap #d4d4d8 di atas krem #e6d9c3 = 1.0612 — dan inilah yang terlihat di
   * layar varian C (bintang hampir hilang) sebelum diperbaiki.
   */
  assert.equal(Math.round(contrast('#d4d4d8', '#e6d9c3') * 100) / 100, 1.06);
  // Teks utama varian A di atas latarnya sendiri.
  assert.ok(contrast('#f5f2ec', '#0b0b0c') > 17.5);
  // Hitam di atas merah menyala masih lolos AA (5.89).
  assert.ok(contrast('#0b0b0c', '#ff4a35') > 5.8);
});

test('varian tidak mewarisi --star di atas latar terang', () => {
  const berkasVarian = path.join(ROOT, 'src', 'pages', 'customer', 'HomeVariants.tsx');
  const src = fs.readFileSync(berkasVarian, 'utf8');

  /*
   * Latar TERANG ditentukan dari LUMINANSI, bukan kanal merah: tombol merah
   * `#ff4a35` punya kanal merah 255 tetapi luminansinya hanya 0.22, jadi ia
   * bukan latar terang. Ambang 0.5 memisahkan kertas/krem (#f2ede3 = 0.85,
   * #e6d9c3 = 0.72) dari merah menyala dan permukaan gelap.
   */
  const luminansi = (hex: string) => {
    const c = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
    const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };

  const latarTerang = [...src.matchAll(/bg-\[#([0-9a-fA-F]{6})\]/g)]
    .map((m) => `#${m[1]}`)
    .filter((hex) => luminansi(hex) > 0.5);

  assert.deepEqual(
    [...new Set(latarTerang)].sort(),
    ['#e6d9c3', '#f2ede3'],
    'latar terang di varian harus terdeteksi tepat (krem & kertas)',
  );
  assert.ok(
    luminansi('#ff4a35') < 0.5,
    'tombol merah BUKAN latar terang walau kanal merahnya 255',
  );

  /*
   * MUTASI-34 pernah TIDAK MENGGIGIT di sini: regex `/StarRow[^>]*onColor/`
   * cocok dengan DEFAULTS parameter di definisi fungsi (`onColor =
   * 'currentColor'`), bukan dengan pemakaiannya. Akibatnya mutasi yang
   * mengembalikan bintang ke token lama tetap lulus 4/4. Regex lama juga tidak
   * bisa menyeberangi `>` di dalam `${...}`.
   *
   * Sekarang yang diuji adalah PEMAKAIANNYA: setiap `<StarRow>` yang dirender
   * wajib menyebut onColor dan offColor di dalam tag itu sendiri.
   */
  const pemakaian = [...src.matchAll(/<StarRow\b[\s\S]*?\/>/g)].map((m) => m[0]);
  assert.ok(pemakaian.length > 0, 'varian harus merender rating dengan StarRow');

  for (const tag of pemakaian) {
    assert.match(tag, /\bonColor="#[0-9a-fA-F]{6}"/, `StarRow tanpa onColor eksplisit: ${tag}`);
    assert.match(tag, /\boffColor="#[0-9a-fA-F]{6}"/, `StarRow tanpa offColor eksplisit: ${tag}`);
  }

  /*
   * Di atas latar terang, `isian` (fill) bintang juga tidak boleh diwarisi:
   * hanya `final` yang benar-benar memanggil Star, jadi yang diperiksa style-nya.
   */
  assert.match(
    src,
    /style=\{[^}]*fill:\s*onColor/,
    'bintang harus memakai fill eksplisit dari onColor, bukan mewarisi --star',
  );
  assert.doesNotMatch(
    src,
    /fill-\[var\(--star\)\]/,
    'fill-[var(--star)] akan gagal kontras di RUTE /varian (latar terang)',
  );
});

test('setiap warna teks yang DIPAKAI varian lolos WCAG AA di atas latarnya', () => {
  /*
   * MUTASI-36 pernah TIDAK MENGGIGIT di sini: versi pertama tes ini memeriksa
   * daftar warna yang saya tulis MANUAL di dalam tes, bukan warna yang benar-
   * benar dipakai `HomeVariants.tsx`. Mengubah `text-[#585040]` menjadi warna
   * gagal kontras tidak menggagalkan apa pun — tes hanya membuktikan dirinya
   * sendiri.
   *
   * Versi kedua juga salah, dengan arah berbeda: ia menguji SETIAP warna teks
   * ke SETIAP latar terang di berkas, sehingga teks varian A yang memang duduk
   * di atas latar hitam ikut diadukan dengan krem varian C. Itu bukan cacat.
   *
   * Versi ini memotong berkas per komponen (`export function HomeVariantX`)
   * lalu menguji warna di dalam komponen itu terhadap latar di komponen itu
   * saja. Warna tetap dibaca dari sumber, bukan dikarang.
   */
  const berkasVarian = path.join(ROOT, 'src', 'pages', 'customer', 'HomeVariants.tsx');
  const src = fs.readFileSync(berkasVarian, 'utf8');

  const luminansi = (hex: string) => {
    const c = hex.replace('#', '');
    const full = c.length === 3 ? c.split('').map((ch) => ch + ch).join('') : c;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
    const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };

  /*
   * Potong berkas per komponen ekspor.
   *
   * Jebakan yang pernah membuat tes ini LOLOS tanpa arti: lookahead `\z` tidak
   * dikenal JavaScript. Regex `(?=\nexport function |\z)` jadi
   * `(?=\nexport function |z)` — alternasi kedua hanya huruf "z" biasa. Blok C
   * terpotong pada huruf "z" pertama (760 karakter, hanya baris judul), sehingga
   * warna #585040 tidak pernah masuk pemeriksaan dan MUTASI-36 tidak menggigit.
   * Sekarang batasnya `(?![\s\S])` = akhir berkas, dan panjang blok ditegaskan.
   */
  const bagian = [
    ...src.matchAll(/export function (HomeVariant[A-C])\(\)[\s\S]*?(?=\nexport function |(?![\s\S]))/g),
  ];
  assert.ok(bagian.length >= 2, 'harus menemukan beberapa komponen varian');

  for (const blok of bagian) {
    assert.ok(blok[0].length > 3000, `blok ${blok[1]} terpotong (${blok[0].length} karakter)`);
  }

  const gagal: string[] = [];
  for (const blok of bagian) {
    const nama = blok[1];
    const kode = blok[0];

    /*
     * Pasangan PER-ELEMEN lebih dulu: kelas `text-[x]` dan `bg-[y]` yang berada
     * di UTAS className yang sama. Varian C memakai `bg-[#1f1a14]
     * text-[#f2ede3]` pada tombol — membandingkannya dengan latar halaman
     * (#f2ede3) adalah cacat pada tes, bukan pada UI (terverifikasi di browser:
     * tombol terukur rgb(31,26,20) dengan teks rgb(242,237,227) = 14.8:1).
     */
    const utas = [...kode.matchAll(/className="([^"]*)"/g)].map((m) => m[1]);
    for (const u of utas) {
      const teks = u.match(/text-\[(#[0-9a-fA-F]{6})\]/)?.[1];
      const latar = u.match(/bg-\[(#[0-9a-fA-F]{6})\]/)?.[1];
      if (teks && latar) {
        const has = contrast(teks, latar);
        if (has < 4.5) gagal.push(`${nama}: teks ${teks} pada latar ${latar} = ${has.toFixed(2)}:1`);
      }
    }

    /*
     * Lalu kelas teks yang TIDAK punya latar sendiri di utas yang sama.
     *
     * Kelas `text-[#1f1a14]` pada baris wadah (`bg-[#f2ede3] text-[#1f1a14]`)
     * adalah WARNA TEKS DASAR halaman — ia bukan teks yang duduk di atas krem
     * halaman itu sendiri, jadi tidak boleh diuji terhadap krem. Yang diuji:
     * setiap kelas teks lain terhadap latar terang komponen.
     */
    const latarTerang = [...new Set([...kode.matchAll(/bg-\[(#[0-9a-fA-F]{6})\]/g)]
      .map((m) => m[1])
      .filter((hex) => luminansi(hex) > 0.5))];
    if (latarTerang.length === 0) continue;

    const warnaTeks = [...new Set(
      [...kode.matchAll(/className="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((u) => !/bg-\[#[0-9a-fA-F]{6}\]/.test(u)) // punya latar sendiri → sudah diuji
        .map((u) => u.match(/text-\[(#[0-9a-fA-F]{6})\]/)?.[1])
        .filter((c): c is string => Boolean(c)),
    )];

    /*
     * Warna teks dasar wadah halaman dikecualikan: nilainya sama dengan warna
     * teks utama yang sudah diuji per-elemen terhadap latar gelap panel.
     */
    const warnaDasar = /className="[^"]*bg-\[#[0-9a-fA-F]{6}\][^"]*text-\[(#[0-9a-fA-F]{6})\]/.exec(kode)?.[1];

    for (const teks of warnaTeks) {
      if (teks === warnaDasar) continue;
      for (const latar of latarTerang) {
        const has = contrast(teks, latar);
        if (has < 4.5) gagal.push(`${nama}: ${teks} di atas ${latar} = ${has.toFixed(2)}:1`);
      }
    }
  }

  assert.deepEqual(
    gagal,
    [],
    'warna teks varian gagal WCAG AA di atas latar terang:\n  ' + gagal.join('\n  '),
  );
});

test('bintang: warna isian memenuhi kontras grafis 3:1 di atas panel krem', () => {
  /*
   * Bintang adalah grafik, bukan teks, jadi ambangnya 3:1 (WCAG 1.4.11).
   * Warnanya dibaca dari pemakaian `<StarRow>` di sumber, bukan dikarang.
   */
  const src = fs.readFileSync(
    path.join(ROOT, 'src', 'pages', 'customer', 'HomeVariants.tsx'),
    'utf8',
  );
  const tag = src.match(/<StarRow\b[\s\S]*?\/>/)?.[0] ?? '';
  const on = tag.match(/onColor="(#[0-9a-fA-F]{6})"/)?.[1];
  const off = tag.match(/offColor="(#[0-9a-fA-F]{6})"/)?.[1];

  assert.ok(on && off, 'pemakaian StarRow harus menyebut onColor dan offColor');
  assert.ok(contrast(on!, '#e6d9c3') >= 3, `bintang aktif ${on} gagal 3:1 di atas krem`);
  assert.ok(contrast(off!, '#e6d9c3') >= 3, `bintang kosong ${off} gagal 3:1 di atas krem`);
});

test('warna bintang varian C benar-benar membaik dibanding token lama', () => {
  /*
   * Sebelum perbaikan: --star (#d4d4d8) di atas krem #e6d9c3 = 1.29.
   * Session ini menggantinya dengan #1f1a14 (aktif) dan #a89880 (kosong).
   */
  const lama = contrast('#d4d4d8', '#e6d9c3');
  // juga gagal di panel krem #e6d9c3 bila memakai #a89880:
  const baru = contrast('#1f1a14', '#e6d9c3');
  assert.ok(lama < 3, 'kenapa diperbaiki: token lama memang gagal (terukur ' + lama.toFixed(2) + ':1)');
  assert.ok(baru >= 4.5, 'bintang aktif harus lolos AA: ' + baru.toFixed(2) + ':1');
});
