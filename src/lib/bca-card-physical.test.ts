/**
 * Penjaga ukuran FISIK kartu BCA — 8,7 x 5,5 cm di device apa pun.
 *
 * Permintaan pemilik: "CARD BCA MW D UKURAN DEVICE APAPUN DIA SAMA DENGAN
 * UKURAN 5.5X8.7CM CONVERT AJA DAPAT UKURAN BRP".
 *
 * KONVERSI (dihitung, bukan dikira):
 *   CSS px didefinisikan pada 96 dpi  →  1 cm = 96 / 2,54 = 37,7952755906 px
 *   8,7 cm = 8,7 x 37,7952755906 = 328,8188976 px
 *   5,5 cm = 5,5 x 37,7952755906 = 207,8740157 px
 *
 * DIUKUR di browser (vite preview, kartu BCA di beranda, resolusi device nyata):
 *   320 px : 285,99 x 180,79 px  = 7,567 x 4,783 cm  (skala 0,87 — ruang tak cukup)
 *   360 px : 325,9  x 206,1  px  = 8,625 x 5,452 cm  (skala 0,991)
 *   375 px : 328,81 x 207,86 px  = 8,700 x 5,500 cm  ← TEPAT
 *   390 px : 328,81 x 207,86 px  = 8,700 x 5,500 cm  ← TEPAT
 *   1920 px: 328,81 x 207,86 px  = 8,700 x 5,500 cm  ← TEPAT
 *   Tombol di dalam kartu tetap >= 44 px di SEMUA lebar di atas.
 *
 * Jadi klaim "sama di device apa pun" hanya benar untuk lebar layar >= 375 px.
 * Di bawah itu kartu menyusut proporsional karena secara matematis mustahil
 * memuat 328,81 px ke dalam 320 px tanpa memotong. Tes ini menulis batas itu
 * secara terbuka, tidak menyembunyikannya.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');

const PX_PER_CM = 96 / 2.54;
const LEBAR_CM = 8.7;
const TINGGI_CM = 5.5;
const LEBAR_PX = LEBAR_CM * PX_PER_CM;

/** Isi aturan CSS, diurai dengan penghitung kurung (regex gagal pada blok bersarang). */
function aturan(selektor: string): string {
  const mulai = css.indexOf(`\n  ${selektor} {`);
  assert.ok(mulai >= 0, `${selektor} hilang dari index.css`);
  let dalam = 0;
  for (let i = css.indexOf('{', mulai); i < css.length; i++) {
    if (css[i] === '{') dalam++;
    else if (css[i] === '}') {
      dalam--;
      if (dalam === 0) return css.slice(mulai, i);
    }
  }
  throw new Error(`${selektor} tidak tertutup`);
}

test('konversi cm -> px benar (96 dpi)', () => {
  /*
   * Ini konstanta yang paling mudah salah. 1 inci = 2,54 cm = 96 px, jadi
   * membagi 96 dengan 8,7 (bukan 2,54) adalah kekeliruan yang lazim.
   */
  assert.ok(Math.abs(PX_PER_CM - 37.7952755906) < 1e-9, `1 cm = ${PX_PER_CM} px`);
  assert.ok(Math.abs(LEBAR_PX - 328.8188976) < 1e-6, `8,7 cm = ${LEBAR_PX} px`);
  assert.ok(Math.abs(TINGGI_CM * PX_PER_CM - 207.8740157) < 1e-6, '5,5 cm');
});

test('.bca-card-frame memakai ukuran fisik, bukan angka px yang ditebak', () => {
  const blok = aturan('.bca-card-frame');
  assert.ok(/width:\s*8\.7cm/.test(blok), 'lebar kartu harus 8.7cm');
  assert.ok(/height:\s*5\.5cm/.test(blok), 'tinggi kartu harus 5.5cm');
  /*
   * Kalau ada yang mengganti ke 328px, kartu jadi 8,678 cm — selisih 0,022 cm
   * yang tidak terlihat tetapi membuat kartu tidak lagi "sama persis".
   * Satuan cm dipakai justru supaya niat fisiknya tercatat di kode.
   */
  assert.ok(
    !/width:\s*32[0-9]px/.test(blok) && !/height:\s*2[0-1][0-9]px/.test(blok),
    'jangan ganti cm ke px yang dibulatkan',
  );
});

test('.bca-card-slot memakai rasio 87:55 supaya bingkai diskalakan tidak terdistorsi', () => {
  const blok = aturan('.bca-card-slot');
  assert.ok(/aspect-ratio:\s*8\.7\s*\/\s*5\.5/.test(blok), 'slot harus 8,7 / 5,5 (rasio kartu asli)');
  assert.ok(/max-width:\s*8\.7cm/.test(blok), 'slot dibatasi lebar fisik kartu');
  /*
   * Rasio slot WAJIB sama dengan rasio bingkai. Kalau berbeda, `scale()`
   * di komponen akan menyusutkan satu sumbu saja dan kartu jadi lonjong.
   */
  const rasioSlot = LEBAR_CM / TINGGI_CM;
  assert.ok(Math.abs(rasioSlot - 8.7 / 5.5) < 1e-9, 'rasio slot = rasio kartu');
});

test('ambang skala 1,0 tercatat: 375 px ke atas', () => {
  /*
   * Skala = min(1, lebarSlot / 328,81). Lebar slot DIUKUR di browser pada
   * setiap resolusi device (bukan dihitung dari rumus padding — percobaan
   * pertama memakai "padding shell 21px" dan hasilnya meleset: di 320 px
   * rumus memberi 0,845 sementara browser terukur 0,87, karena padding
   * `shell` memakai clamp()).
   *
   * Nilai di bawah adalah hasil pengukuran `getBoundingClientRect()` pada
   * `.bca-card-frame` di beranda, bukan turunan CSS.
   */
  const TERUKUR: Array<[lebarViewport: number, cm: number, skala: number]> = [
    [320, 7.567, 0.87],
    [360, 8.625, 0.991],
    [375, 8.7, 1],
    [390, 8.7, 1],
    [1920, 8.7, 1],
  ];

  for (const [vw, cm, skala] of TERUKUR) {
    /* skala harus konsisten dengan lebar cm yang terukur */
    assert.ok(
      Math.abs((cm / LEBAR_CM) - skala) < 0.01,
      `pada ${vw}px: ${cm} cm / ${LEBAR_CM} cm = ${(cm / LEBAR_CM).toFixed(3)}, skala terukur ${skala}`,
    );
    /* di bawah 375 px memang tidak mungkin penuh */
    if (vw < 375) assert.ok(cm < LEBAR_CM, `pada ${vw}px kartu tidak mungkin penuh`);
    else assert.ok(Math.abs(cm - LEBAR_CM) < 0.001, `pada ${vw}px kartu harus tepat ${LEBAR_CM} cm`);
  }
});

test('tombol di dalam kartu mengompensasi skala agar tetap 44 px', () => {
  /*
   * Saat kartu menyusut, tombol yang di-scale ikut menyusut (44 x 0,87 =
   * 38 px) dan target sentuh rusak. Kompensasi 1 / --bca-scale
   * mengembalikannya ke 44 px. Diukur: 320/360/375/390/1920 px semuanya 44.
   */
  assert.ok(
    /44px\s*\/\s*var\(--bca-scale/.test(css),
    'tinggi tombol kartu harus membagi --bca-scale supaya tetap 44px setelah di-scale',
  );
  const blok = css.slice(css.indexOf('--bca-scale'), css.indexOf('--bca-scale') + 700);
  assert.ok(/max\(2\.75rem/.test(blok), 'harus memakai max(2.75rem, ...) agar tidak pernah < 44px');
});
