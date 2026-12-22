/**
 * Penjaga target sentuh 44px setelah putaran Web Interface Guidelines.
 *
 * DIUKUR dengan hit-test `elementFromPoint` di tier produksi (dist/ disajikan
 * tanpa cache), menyapu setiap kontrol di beranda. Bukan dari kotak visual:
 * kotak visual tautan memang 20px, yang diuji adalah AREA TANGKAP.
 *
 *   sebelum: 320px -> 0 gagal | 390px -> 3 gagal | 768px -> 0 | 1280px -> 6 gagal
 *   sesudah: 320px -> 0 gagal | 390px -> 0 gagal | 768px -> 0 | 1280px -> 0 gagal
 *
 * TEMUAN YANG DIPERBAIKI:
 *   "Baca semua ulasan" / "Lihat semua FAQ"  40px (`.link-underline` -10px)
 *   logo footer                               24px (TIDAK diperluas sama sekali)
 *   nav desktop (Katalog/Lacak/FAQ/...)       36px (`h-9` di header)
 *   "Mulai pesan" (`.btn-sm`)                 40px, lalu 42px setelah -2px
 *
 * KOREKSI PENGUKURAN SAYA SENDIRI: di awal putaran ini saya melaporkan
 * "49 elemen tanpa indikator fokus". Itu SALAH — saya memakai
 * `getComputedStyle` pada `outlineStyle` saat elemen BELUM difokus, jadi
 * `:focus-visible` tidak aktif dan hasilnya selalu 'none'. Setelah difokus
 * sungguhan (el.focus()), 0 dari 38 kontrol kehilangan indikator.
 *
 * Jebakan lain yang tertangkap: `elementFromPoint` mengembalikan `null` jika
 * titik berada di luar viewport. Tanpa `scrollIntoView` lebih dulu, elemen
 * yang sebenarnya baik-baik saja dilaporkan gagal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');

/** Isi satu aturan CSS, diurai dengan penghitung kurung. */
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

/** Ambil nilai inset vertikal dari deklarasi `inset` atau top/bottom. */
function insetVertikal(blok: string): number {
  /*
   * Komentar CSS di dalam aturan ini memuat "2x4" dan "42px"; tanpa
   * membuang komentar dulu, regex bisa menangkap angka dari prosa.
   * Pelajaran yang sama sudah tercatat di hig-touch-target.test.ts.
   */
  const bersih = blok.replace(/\/\*[\s\S]*?\*\//g, '');
  const inset = bersih.match(/inset:\s*(-?[\d.]+)px/);
  if (inset) return Math.abs(Number(inset[1]));
  const atas = bersih.match(/top:\s*(-?[\d.]+)px/);
  const bawah = bersih.match(/bottom:\s*(-?[\d.]+)px/);
  if (atas && bawah) return Math.max(Math.abs(Number(atas[1])), Math.abs(Number(bawah[1])));
  throw new Error('inset vertikal tidak ditemukan: ' + bersih.trim().slice(0, 120));
}

test('.link-underline memberi area 44px untuk teks 20px', () => {
  /*
   * Teks tautan sebaris 20px. Diukur: dengan -10px area tangkap = 40px
   * (GAGAL 44px). Dengan -12px = 44px (lulus).
   */
  const blok = aturan('.link-underline::before');
  const perluas = insetVertikal(blok);
  const tinggiTeks = 20;
  const area = tinggiTeks + 2 * perluas;
  assert.ok(area >= 44, `.link-underline: ${tinggiTeks} + 2x${perluas} = ${area}px < 44px`);
  assert.ok(/left:\s*-8px/.test(blok), 'perluasan horizontal harus tetap -8px agar tidak menabrak tetangga');
});

test('.link-underline-tight memberi area 44px untuk teks kecil (16px)', () => {
  /*
   * Tautan bantuan WhatsApp di footer drawer pelanggan memakai `text-xs`
   * (line-height 16px). Diukur di Chromium: `.link-underline` saja hanya
   * 39,5px area tangkap (16 + 2x12). Varian ketat memakai -16px -> 48px.
   */
  const blok = aturan('.link-underline-tight::before');
  const perluas = insetVertikal(blok);
  const tinggiTeks = 16;
  const area = tinggiTeks + 2 * perluas;
  assert.ok(area >= 44, `.link-underline-tight: ${tinggiTeks} + 2x${perluas} = ${area}px < 44px`);
});

test('.btn-sm memberi area 44px untuk tinggi terukur 40px', () => {
  /*
   * `.btn-sm` menetapkan height 2.25rem (36px), tetapi kelas `h-10` di
   * pemakaian menang sehingga tinggi TERUKUR 40px. -2px hanya memberi
   * 42px (masih gagal); -4px memberi 48px.
   */
  const blok = aturan('.btn-sm::before');
  const perluas = insetVertikal(blok);
  const tinggiTerukur = 40;
  const area = tinggiTerukur + 2 * perluas;
  assert.ok(area >= 44, `.btn-sm: ${tinggiTerukur} + 2x${perluas} = ${area}px < 44px`);
});

test('`.btn` harus position:relative agar ::before mengukur ke tombolnya', () => {
  /*
   * Tanpa ini, `::before` pada `.btn-sm` mengukur terhadap leluhur berposisi
   * dan perluasan 44px tidak pernah tercapai walau CSS-nya "benar".
   * Diukur di browser: sebelum perbaikan `position: static` dan
   * `::before` `content: none`.
   */
  const blok = aturan('.btn');
  assert.ok(/position:\s*relative/.test(blok), '.btn wajib position:relative');
});

test('logo footer diperluas, bukan dibiarkan 24px', () => {
  /*
   * Logo footer diukur 24px dan TIDAK punya perluasan apa pun, sementara
   * logo header sudah memakai `before:-inset-y-3`. Selisih ini yang lolos
   * dari putaran sebelumnya karena hanya header yang diperiksa.
   */
  const footer = readFileSync(join(akar, 'src', 'components', 'layout', 'Footer.tsx'), 'utf8');
  const baris = footer.split(/\n/).find((b) => b.includes('aria-label="in.torma beranda"'));
  assert.ok(baris, 'tautan logo footer tidak ditemukan');
  assert.ok(
    /before:-inset-y-3/.test(baris),
    'logo footer butuh `before:-inset-y-3` (24 + 12x2 = 48px area), ditemukan: ' + baris.trim().slice(0, 120),
  );
});

test('nav desktop diperluas ke 44px tanpa mengubah tinggi visual', () => {
  /*
   * `h-9` = 36px diukur dengan hit-test di 1280px. `before:-inset-y-1`
   * menambah 4px tiap sisi = 44px, dan header tidak bergeser karena
   * pseudo-element ber-absolute.
   */
  const header = readFileSync(join(akar, 'src', 'components', 'layout', 'Header.tsx'), 'utf8');
  const cari = header.indexOf('NAV_LINKS.map');
  assert.ok(cari >= 0, 'NAV_LINKS tidak ditemukan');
  const potongan = header.slice(cari, cari + 900);
  assert.ok(
    /before:-inset-y-1/.test(potongan),
    'tautan nav desktop butuh `before:-inset-y-1` agar 36px menjadi 44px',
  );
  assert.ok(/relative/.test(potongan), 'tautan nav harus `relative` agar ::before bekerja');
  assert.ok(/h-9/.test(potongan), 'tinggi visual nav tidak boleh berubah (tetap h-9)');
});

test('nav sidebar admin diperluas ke 44px tanpa mengubah tata letak', () => {
  /*
   * DIUKUR di browser (1280px, iframe `/admin/stiker`): 29 tautan sidebar
   * ber-tinggi 36px dan TIDAK punya perluasan `::before` sama sekali —
   * `position: static`, `content: none`. Artinya seluruh navigasi admin
   * melanggar target sentuh 44px, dan tes 44px yang ada tidak menangkapnya
   * karena hanya memeriksa header & footer publik.
   *
   * Perbaikan memakai pola yang sama seperti nav publik: `::before`
   * transparan ber-absolute, sehingga tata letak tidak bergeser sedikit pun.
   */
  const shell = readFileSync(join(akar, 'src', 'components', 'layout', 'AdminShell.tsx'), 'utf8');
  /* Sidebar memakai ADMIN_NAV.filter(...).map — bukan ADMIN_NAV.map. */
  const mulai = shell.indexOf('ADMIN_NAV.filter');
  assert.ok(mulai >= 0, 'ADMIN_NAV.filter tidak ditemukan di AdminShell.tsx');
  const potongan = shell.slice(mulai, mulai + 1600);

  assert.ok(/relative/.test(potongan), 'tautan sidebar harus `relative` agar ::before bekerja');
  assert.ok(
    /before:h-11/.test(potongan),
    'tautan sidebar butuh `before:h-11` (44px) sebagai area tangkap',
  );
  assert.ok(
    /before:content-\[\x27\x27\]/.test(potongan),
    '`::before` tanpa `content` tidak pernah dirender',
  );
  /*
   * Tinggi visual TIDAK boleh ikut membesar: pengguna sudah menyetujui
   * tata letak sidebar. `py-2` + `text-sm` = 36px yang terlihat.
   */
  assert.ok(/py-2/.test(potongan), 'tinggi visual sidebar tidak boleh berubah');
});

test('tombol toggle menu & tutup overlay admin diperluas ke 44px lewat ::before', () => {
  /*
   * Diukur di browser: tombol menu `size-9` = 36px dan tombol tutup
   * `size-7` = 28px. Perluasan `before:-inset-1` (4px tiap sisi) dan
   * `before:-inset-2` (8px tiap sisi) membuat area tangkap 44px tanpa
   * mengubah ukuran visual header/overlay.
   */
  const shell = readFileSync(join(akar, 'src', 'components', 'layout', 'AdminShell.tsx'), 'utf8');

  const buka = shell.split('\n').find((b) => b.includes('aria-label="Buka navigasi admin"')) ?? '';
  const barisBuka = shell.slice(shell.indexOf('aria-label="Buka navigasi admin"'), shell.indexOf('aria-label="Buka navigasi admin"') + 700);
  assert.ok(buka, 'tombol buka navigasi admin tidak ditemukan');
  assert.match(barisBuka, /size-9\b/);
  assert.match(barisBuka, /before:-inset-1\b/);
  assert.match(barisBuka, /before:content-\[''\]|before:content-\[\x27\x27\]/);
  assert.ok(36 + 2 * 4 >= 44, '36px + 2x4px harus >= 44px');

  const barisTutup = shell.slice(shell.indexOf('aria-label="Tutup menu admin"'), shell.indexOf('aria-label="Tutup menu admin"') + 700);
  assert.ok(barisTutup, 'tombol tutup menu admin tidak ditemukan');
  assert.match(barisTutup, /size-7\b/);
  assert.match(barisTutup, /before:-inset-2\b/);
  assert.match(barisTutup, /before:content-\[''\]|before:content-\[\x27\x27\]/);
  assert.ok(28 + 2 * 8 >= 44, '28px + 2x8px harus >= 44px');
});
