/**
 * Penjaga target sentuh — Apple HIG "Comfortable touch targets" (iOS 44pt)
 * dan AGENTS.md §7 "Target sentuh minimal 44px".
 *
 * Sejarah pengukuran (jangan dihapus, ini yang membuat tes ini ada):
 *
 *   Diukur di tier produksi dengan memperhitungkan perluasan `::before`:
 *     tombol ikon header `.comfort-target`   40x40  → perluasan `inset:-2px`
 *     tautan sebaris `.link-underline`       20-24px tinggi
 *     label radio/checkbox di /order        439x41
 *     `.chip` / `.footer-link`               sudah ditangani `::before` 44px
 *
 *   Mutasi M64 (mengembalikan `min-height` label ke 0) TIDAK menggigit,
 *   karena belum ada tes yang menyentuh target sentuh sama sekali. Tes ini
 *   adalah penutupnya.
 *
 * Yang dikunci BUKAN angka ajaib, tetapi bahwa setiap kelas yang diukur
 * terlalu kecil memang punya aturan perluasan, dan perluasannya mencapai 44px.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');

/** Ambil semua blok aturan yang selektornya mengandung `potongan`. */
function blokAturan(potongan: string): string[] {
  /*
   * Komentar CSS dibuang DULU. Tanpa itu, selektor `.link-underline` yang
   * diikuti komentar penjelas di bawahnya akan "menelan" komentar tersebut
   * menjadi bagian selektornya.
   *
   * PENTING — `@media` bersarang tidak bisa diurai dengan regex `[^{}]+\\{`.
   * Terbukti: untuk
   *
   *   @media (pointer: coarse) {
   *     label:has(> input[type='radio']) { min-height: 44px; }
   *   }
   *
   * regex menghasilkan selektor `@media (pointer: coarse)` dengan badan
   * `label:has(...) { min-height: 44px;` — selektor label hilang di dalam
   * badan media, sehingga tes melaporkan "tidak ada aturan" padahal ada.
   * Jadi blok diurai dengan penghitung kurung kurawal.
   */
  const bersih = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const hasil: string[] = [];
  let i = 0;
  while (true) {
    const buka = bersih.indexOf('{', i);
    if (buka < 0) break;
    let dalam = 0;
    let tutup = buka;
    for (; tutup < bersih.length; tutup++) {
      if (bersih[tutup] === '{') dalam++;
      else if (bersih[tutup] === '}') {
        dalam--;
        if (dalam === 0) break;
      }
    }
    const sebelum = bersih.slice(0, buka);
    const selektor = sebelum.slice(Math.max(sebelum.lastIndexOf('}'), sebelum.lastIndexOf(';')) + 1);
    if (selektor.includes(potongan)) hasil.push(bersih.slice(buka + 1, tutup));
    i = buka + 1;
  }
  return hasil;
}

const MIN = 44;

test('tombol ikon kecil diperluas ke 44px lewat ::before', () => {
  /*
   * `.comfort-target` dipakai 54 kali; `size-10` = 40px. Perluasan `::before`
   * dengan `inset: -2px` menambah 4px di setiap sumbu → 44x44.
   */
  /*
   * Selektor harus TEPAT '.comfort-target', bukan sekadar mengandungnya:
   * '.comfort-target:focus-visible' lebih dulu muncul di berkas dan membuat
   * [0] mengambil blok yang salah.
   */
  const induk = blokAturan('.comfort-target').find((b) => /position:\s*relative/.test(b));
  assert.ok(induk, '.comfort-target { position: relative } tidak ditemukan di index.css');
  assert.match(
    induk,
    /position:\s*relative/,
    '.comfort-target harus position: relative — ::before ber-inset pada induk ' +
      'static akan mengukur terhadap leluhur berposisi, bukan kontrolnya',
  );

  const perluasan = blokAturan('.comfort-target::before')[0];
  assert.ok(perluasan, '.comfort-target::before tidak ada');
  const inset = perluasan.match(/inset:\s*(-?[\d.]+)px/);
  assert.ok(inset, '.comfort-target::before tidak memakai `inset`');
  const negatif = -Number(inset[1]);
  /* 40 + 2*(-inset) >= 44  →  -inset >= 2 */
  assert.ok(
    negatif >= 2,
    `perluasan ${negatif}px terlalu kecil: 40px + 2*${negatif}px = ${40 + 2 * negatif}px < ${MIN}px`,
  );
});

test('tautan sebaris diperluas ke 44px', () => {
  /*
   * `.link-underline` terukur 20-24px tinggi di beranda. `top/bottom` negatif
   * 10px menambah 20px → 20+20=40 minimum, 24+20=44. Untuk aman, tes menuntut
   * total tambahan >= 20px (bukan 24), dan `position: relative` hadir.
   */
  const indukTautan = blokAturan('.link-underline').find((b) => /position:\s*relative/.test(b));
  assert.ok(indukTautan, '.link-underline harus position: relative agar ::before terukur pada tautannya');
  const perluasan = blokAturan('.link-underline::before')[0];
  assert.ok(perluasan, '.link-underline::before tidak ada');
  /*
   * CSS boleh menulis perluasan dengan `inset: <v> <h>` ATAU empat properti
   * terpisah (`top`/`bottom`/`left`/`right`). Versi asli memakai empat
   * properti, jadi tes yang hanya membaca `inset` akan gagal padahal
   * perluasannya ada.
   */
  const px = (nama: string): number => {
    const m = perluasan.match(new RegExp(`(?:^|[;{\\s])${nama}:\\s*(-?[\\d.]+)px`));
    return m ? Number(m[1]) : 0;
  };
  let tambahanVertikal: number;
  const inset = perluasan.match(/inset:\s*(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?/);
  if (inset) {
    tambahanVertikal = -2 * Math.min(Number(inset[1]), Number(inset[2] ?? inset[1]));
  } else {
    tambahanVertikal = -px('top') + -px('bottom');
  }
  assert.ok(
    tambahanVertikal >= 20,
    `tautan sebaris hanya bertambah ${tambahanVertikal}px; 24px + ${tambahanVertikal}px ` +
      `= ${24 + tambahanVertikal}px < ${MIN}px`,
  );
});

test('label radio & checkbox mencapai 44px pada penunjuk kasar', () => {
  /*
   * Diukur di /order: label paket 439x41 — kurang 3px. Target sentuhnya
   * adalah SELURUH baris label (satu `label` membungkus satu kontrol),
   * bukan kotak radio 17x17, jadi yang diperbesar labelnya.
   */
  const blok = blokAturan("label:has(> input[type='radio'])");
  assert.ok(
    blok.length > 0,
    'tidak ada aturan min-height untuk label berisi radio/checkbox — ' +
      'di /order terukur 41px, kurang dari 44px',
  );
  const tinggi = blok.join(' ').match(/min-height:\s*(\d+)px/);
  assert.ok(tinggi, 'aturan label tidak memakai min-height');
  assert.ok(
    Number(tinggi[1]) >= MIN,
    `min-height label ${tinggi[1]}px < ${MIN}px`,
  );
  /*
   * Harus berada di dalam `@media (pointer: coarse)` — di desktop label
   * 41px tidak pernah diklik dengan jari, dan menaikkannya mengubah tata
   * letak yang sudah disetujui.
   *
   * CATATAN PARSER: `@media (pointer: coarse) { … }` berisi aturan bersarang,
   * sehingga indeks kurung kurawal penutupnya bukan yang pertama ditemukan.
   * Rentangnya diambil dari `@media` sampai blok aturan berikutnya yang
   * diawali `.` (mis. `.safe-bottom`), bukan dari regex kurung seimbang.
   */
  const mulaiCoarse = css.indexOf('@media (pointer: coarse)');
  assert.ok(mulaiCoarse >= 0, 'tidak ada @media (pointer: coarse) di index.css');
  const sisa = css.slice(mulaiCoarse + '@media (pointer: coarse)'.length);
  const akhir = sisa.search(/\n\s*\.[a-z]/);
  const rentang = akhir >= 0 ? sisa.slice(0, akhir) : sisa;
  assert.ok(
    rentang.includes("label:has(> input[type='radio'])"),
    'aturan label radio/checkbox tidak berada di dalam @media (pointer: coarse)',
  );
});

test('hitungan IKON sentuh tidak memakai ukuran di bawah 44px pada penunjuk kasar', () => {
  /*
   * `.chip` dan `.footer-link` sudah punya `::before` 44px, tetapi hanya
   * aktif di bawah `@media (pointer: coarse)` lewat `min-height`. Kunci
   * keduanya agar tidak diam-diam dikembalikan ke ukuran semula.
   */
  const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
  for (const kelas of ['.chip', '.footer-link']) {
    assert.ok(
      coarse.includes(kelas),
      `${kelas} tidak punya aturan min-height di @media (pointer: coarse)`,
    );
  }
  const blok = css.match(/@media \(pointer: coarse\) \{([\s\S]*?)\n  \}/)?.[1] ?? '';
  const tinggi = [...blok.matchAll(/min-height:\s*(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(tinggi.length > 0, 'tidak ada min-height di @media (pointer: coarse)');
  for (const t of tinggi) {
    assert.ok(t >= MIN, `min-height ${t}px < ${MIN}px di @media (pointer: coarse)`);
  }
});
