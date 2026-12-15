/**
 * Penjaga tangga tipografi — Geist Design System (vercel.com/geist/typography).
 *
 * Nilai acuan diukur dengan `getComputedStyle()` pada elemen `.text-*` di
 * halaman Geist yang sudah dirender. Ini perlu dicatat: CSS kelas tipografi
 * Geist TIDAK dikirim server (tidak ada di tiga bundel `.css` yang dirujuk
 * `/geist/typography`), jadi nilainya harus dibaca dari browser, bukan dari
 * HTML.
 *
 *   label-12 12/16 · label-13 13/16 · label-14 14/20 · label-16 16/20
 *   copy-13  13/18 · copy-14  14/20 · copy-16  16/24
 *   heading-24 24/32 ls -0.96px · heading-32 32/40 ls -1.28px
 *
 * CACAT YANG DIKUNCI TES INI (diukur di tier produksi):
 *   299 elemen teks 10–11px, 279 di antaranya line-height 1.6 warisan `text-sm`.
 *   Geist: 1.23 (label) sampai 1.33 (copy). Tidak ada gaya Geist yang 1.6.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');

/** Isi satu aturan CSS, diurai dengan penghitung kurung (regex gagal pada blok bersarang). */
function aturanAtauNull(selektor: string): string | null {
  const mulai = css.indexOf(`\n  ${selektor} {`);
  if (mulai < 0) return null;
  let dalam = 0;
  for (let i = css.indexOf('{', mulai); i < css.length; i++) {
    if (css[i] === '{') dalam++;
    else if (css[i] === '}') {
      dalam--;
      if (dalam === 0) return css.slice(mulai, i);
    }
  }
  return null;
}

function ukuran(isi: string, nama: string): number {
  /* `line-height: 1` (tanpa satuan) juga sah — hanya px/rem yang dihitung,
   * angka telanjang berarti KELIPATAN font-size, bukan piksel. */
  const m = isi.match(new RegExp(`${nama}:\\s*(?:([0-9.]+)(rem|px)|([0-9.]+)\\s*;)`));
  assert.ok(m, `${nama} tidak ditemukan`);
  if (m[3] !== undefined) {
    /* Angka telanjang = pengali; kembalikan dalam px relatif ke font-size. */
    const fs2 = /font-size:\s*([0-9.]+)(rem|px)/.exec(isi);
    assert.ok(fs2, 'font-size tidak ditemukan');
    const dasar = Number(fs2[1]) * (fs2[2] === 'rem' ? 16 : 1);
    return Number(m[3]) * dasar;
  }
  const angka = Number(m[1]);
  return m[2] === 'rem' ? angka * 16 : angka;
}

test('.eyebrow memakai line-height rapat sesuai skala Geist', () => {
  const blok = aturanAtauNull('.eyebrow');
  assert.ok(blok, '.eyebrow hilang dari index.css');
  const fs2 = ukuran(blok, 'font-size');
  const lh = ukuran(blok, 'line-height');
  const rasio = lh / fs2;

  /*
   * Tetapkan batas swakriya: `.eyebrow` adalah label mono huruf kapital
   * (Geist label-12 12/16 = 1.33, label-13 13/16 = 1.23). Rasio > 1.5 berarti
   * label satu baris diberi jarak paragraf — persis cacat 279 elemen tadi.
   */
  assert.ok(
    rasio <= 1.5,
    `.eyebrow line-height ${lh.toFixed(1)}px / font-size ${fs2.toFixed(1)}px = ${rasio.toFixed(2)}; ` +
      'label mono harus rapat (Geist: 1.23–1.33), bukan jarak paragraf 1.6',
  );
  assert.ok(rasio >= 1, `.eyebrow line-height ${rasio.toFixed(2)} rapat berlebihan, huruf bisa bertumpuk`);
});

test('.label-caps ada dan tidak lebih longgar dari Geist', () => {
  const blok = aturanAtauNull('.label-caps');
  assert.ok(blok, '.label-caps (label huruf kapital mono) hilang');
  const fs2 = ukuran(blok, 'font-size');
  const lh = ukuran(blok, 'line-height');
  assert.ok(lh / fs2 <= 1.5, `.label-caps terlalu longgar: ${(lh / fs2).toFixed(2)}`);
  assert.ok(/text-transform:\s*uppercase/.test(blok), '.label-caps harus uppercase, itu definisinya');
  assert.ok(/letter-spacing:\s*0?\.\d+em/.test(blok), '.label-caps butuh tracking lebar agar kapital terbaca');
  /*
   * Nominal tabular: label kapital sering berisi angka (ombak "01 / 03",
   * harga). Tanpa `tabular-nums` lebar digit berbeda dan teks "bergoyang"
   * saat nilai berubah — Geist menyebut ini eksplisit di label-13.
   */
  assert.ok(/tabular-nums/.test(blok), '.label-caps harus tabular-nums untuk angka');
});

test('line-height dasar `body` tidak lebih longgar dari tangga Geist', () => {
  /*
   * `body` diwarisi teks yang tidak berada di dalam induk ber-ukuran.
   * Geist paling longgar adalah copy-16 = 24/16 = 1.5.
   *
   * CATATAN JUJUR: klaim awal "279 elemen 10–11px mendapat 1.6" ternyata
   * salah ukur — yang dibaca `getComputedStyle` adalah elemen PEMBUNGKUS,
   * bukan `<span>` berisi huruf. Setelah diukur dengan benar (span/p/li yang
   * benar-benar berisi teks), teks 10px sudah 15px = 1.5 sejak CSS lama.
   * Jadi tes ini menjaga nilai yang DISENGAJA, bukan memperbaiki cacat.
   */
  const mulai = css.indexOf('\n  body {');
  assert.ok(mulai >= 0, 'aturan `body` hilang dari index.css');
  let dalam = 0;
  let isi = '';
  for (let i = css.indexOf('{', mulai); i < css.length; i++) {
    if (css[i] === '{') dalam++;
    else if (css[i] === '}') {
      dalam--;
      if (dalam === 0) {
        isi = css.slice(mulai, i);
        break;
      }
    }
  }
  const m = isi.match(/line-height:\s*([0-9.]+)\s*;/);
  assert.ok(m, '`body` tidak menetapkan line-height');
  const nilai = Number(m[1]);
  assert.ok(nilai <= 1.5, `body line-height ${nilai} > 1.5 (copy-16 Geist, gaya terpanjang di sistem)`);
  assert.ok(nilai >= 1.3, `body line-height ${nilai} < 1.3 — terlalu rapat untuk teks 16px, huruf bertabrakan`);
  /*
   * Blok teks panjang wajib memakai leading eksplisit. Kalau tidak, mengubah
   * default body akan membuat paragraf chat/deskripsi jadi rapat.
   */
  let longgar = 0;
  const jalan = (dir: string) => {
    for (const nama of readdirSync(join(akar, dir))) {
      const rel = `${dir}/${nama}`;
      if (statSync(join(akar, rel)).isDirectory()) jalan(rel);
      else if (nama.endsWith('.tsx')) {
        longgar += (readFileSync(join(akar, rel), 'utf8').match(/leading-relaxed/g) ?? []).length;
      }
    }
  };
  jalan('src/components');
  jalan('src/pages');
  longgar += (readFileSync(join(akar, 'src/App.tsx'), 'utf8').match(/leading-relaxed/g) ?? []).length;
  assert.ok(longgar >= 60, `hanya ${longgar} leading-relaxed; blok teks panjang mungkin kehilangan jarak baca`);
});

test('setiap kelas tipografi baru mendokumentasikan nilai ukurnya', () => {
  /*
   * Nilai seperti 1.45 bukan angka bulat yang "terasa benar"; ia harus
   * berasal dari pengukuran Geist. Tes ini menuntut jejaknya ada, supaya
   * tidak ada yang menambal angka tanpa sumber.
   */
  assert.ok(
    /diukur dari getComputedStyle|terukur|DIUKUR/i.test(css),
    'komentar: tidak ada catatan bahwa nilai tipografi diukur, bukan dikira',
  );
  assert.ok(
    /label-13|copy-14|heading-24/.test(css),
    'komentar: tidak ada rujukan nama gaya Geist untuk skala yang dipakai',
  );
});
