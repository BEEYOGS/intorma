/**
 * Penjaga putaran UI/UX: kartu BCA berukuran fisik tetap, struktur daftar &
 * label aksesibel, role kalender, kontras tema terang, dan robots.txt.
 *
 * Semua temuan di bawah berasal dari pengukuran (Lighthouse + CDP/axe), bukan
 * dugaan. Tes membaca berkas sumber sebagai kebenaran supaya regresi apa pun
 * gagal sebelum masuk produksi.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BCA_CARD_HEIGHT_PX,
  BCA_CARD_WIDTH_PX,
  cmToCssPx,
} from './bca-card-size';

const root = process.cwd();
const baca = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const css = baca('src/index.css');
const home = baca('src/pages/customer/HomePage.tsx');
const variants = baca('src/pages/customer/HomeVariants.tsx');
const reviews = baca('src/pages/customer/ReviewsPage.tsx');
const catalog = baca('src/pages/customer/CatalogPage.tsx');
const track = baca('src/pages/customer/TrackPage.tsx');
const datePicker = baca('src/components/ui/DatePicker.tsx');
const calendar = baca('src/components/ui/GeistCalendar.tsx');
const printMockup = baca('src/components/ui/PrintMockup.tsx');
const bcaSource = baca('src/components/ui/BcaBankCard.tsx');
const footerSource = baca('src/components/layout/Footer.tsx');
const adminShell = baca('src/components/layout/AdminShell.tsx');
const mobileNav = baca('src/components/layout/MobileBottomNav.tsx');

/** Ambil isi blok aturan CSS berdasarkan selektor persis. */
function blokAturan(selektor: string): string {
  const awal = css.indexOf(`${selektor} {`);
  assert.ok(awal >= 0, `blok ${selektor} tidak ditemukan di src/index.css`);
  const tutup = css.slice(awal).match(/\n\s*\}/);
  assert.ok(tutup && tutup.index !== undefined && tutup.index > 0, `blok ${selektor} tidak ditutup`);
  return css.slice(awal, awal + tutup.index);
}

function tokenTema(selektor: ':root' | 'html.dark'): Record<string, string> {
  const awal = css.indexOf(`${selektor} {`);
  assert.ok(awal >= 0, `blok ${selektor} tidak ditemukan`);
  const akhir = css.indexOf('\n}', awal);
  const isi = css.slice(awal, akhir);
  const hasil: Record<string, string> = {};
  for (const baris of isi.split('\n')) {
    const cocok = baris.match(/^\s*(--[a-z0-9-]+):\s*([^;]+);/i);
    if (cocok) hasil[cocok[1]] = cocok[2].trim();
  }
  return hasil;
}

function hexKeRgb(hex: string): [number, number, number] {
  const bersih = hex.trim().replace('#', '');
  const penuh =
    bersih.length === 3
      ? bersih
          .split('')
          .map((c) => c + c)
          .join('')
      : bersih;
  assert.match(penuh, /^[0-9a-f]{6}$/i, `bukan hex: ${hex}`);
  return [
    parseInt(penuh.slice(0, 2), 16),
    parseInt(penuh.slice(2, 4), 16),
    parseInt(penuh.slice(4, 6), 16),
  ];
}

function campurRgba(latarHex: string, rgba: string): [number, number, number] {
  const cocok = rgba.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
  assert.ok(cocok, `format warna tidak dikenali: ${rgba}`);
  const fg = [Number(cocok[1]), Number(cocok[2]), Number(cocok[3])];
  const alpha = cocok[4] === undefined ? 1 : Number(cocok[4]);
  const bg = hexKeRgb(latarHex);
  return fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha))) as [
    number,
    number,
    number,
  ];
}

function luminansi([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function kontras(
  depan: string | [number, number, number],
  latar: string | [number, number, number],
): number {
  const a = typeof depan === 'string' ? hexKeRgb(depan) : depan;
  const b = typeof latar === 'string' ? hexKeRgb(latar) : latar;
  const [x, y] = [luminansi(a), luminansi(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test('kartu BCA 8,7 x 5,5 cm = 328,82 x 207,87 CSS px @96dpi', () => {
  assert.ok(Math.abs(BCA_CARD_WIDTH_PX - 328.8189) < 0.001);
  assert.ok(Math.abs(BCA_CARD_HEIGHT_PX - 207.874) < 0.001);
  assert.ok(Math.abs(BCA_CARD_WIDTH_PX / BCA_CARD_HEIGHT_PX - 8.7 / 5.5) < 1e-9);
  assert.ok(Math.abs(cmToCssPx(8.7) - BCA_CARD_WIDTH_PX) < 1e-9);
});

test('kartu BCA memakai ukuran fisik tetap dan hanya mengecil bila kontainer sempit', () => {
  const slot = blokAturan('.bca-card-slot');
  const frame = blokAturan('.bca-card-frame');

  assert.match(slot, /width:\s*100%/);
  assert.match(slot, /max-width:\s*8\.7cm/);
  assert.match(slot, /aspect-ratio:\s*8\.7 \/ 5\.5/);
  assert.match(frame, /width:\s*8\.7cm/);
  assert.match(frame, /height:\s*5\.5cm/);

  // Skala fallback tidak pernah memperbesar melewati ukuran fisik.
  assert.match(bcaSource, /Math\.min\(1,\s*width \/ BCA_CARD_WIDTH_PX\)/);
  assert.match(bcaSource, /compact\?: boolean/);
  assert.doesNotMatch(bcaSource, /if \(compact\)|compact \?/);
  // Label tombol memuat teks terlihat (label-content-name-mismatch).
  assert.ok(bcaSource.includes('aria-label="Balik kartu, lihat sisi belakang"'));
  assert.ok(bcaSource.includes('<span>Balik</span>'));
  assert.ok(bcaSource.includes('aria-label="Depan kartu, kembali ke sisi depan"'));
  assert.ok(bcaSource.includes('<span>Depan</span>'));
  assert.ok(bcaSource.includes('Salin nomor rekening'));
  assert.ok(bcaSource.includes('Disalin: nomor rekening'));
  // Semua tombol/tautan di kartu setinggi 44px (h-11), dan tetap 44px saat
  // bingkai diskalakan di kontainer sempit lewat kompensasi 1 / --bca-scale.
  assert.ok((bcaSource.match(/\bh-11\b/g) ?? []).length >= 5);
  assert.ok(bcaSource.includes("'--bca-scale': scale"));
  const kompensasi = blokAturan('.bca-face button,\n.bca-face a');
  assert.match(kompensasi, /height:\s*max\(2\.75rem,\s*calc\(44px \/ var\(--bca-scale, 1\)\)\)/);
});

test('kartu BCA memakai gaya kartu hitam dengan chip emas dan tanda Mastercard', () => {
  // Referensi pemilik produk: kartu hitam bergaya Mastercard (chip emas,
  // nomor putih timbul, wordmark Mastercard di kanan bawah).
  assert.ok(bcaSource.includes('aria-label="Mastercard"'));
  assert.ok(bcaSource.includes('fill="#eb001b"'));
  assert.ok(bcaSource.includes('fill="#f79e1b"'));
  assert.ok(bcaSource.includes('chipAccentId'));
  assert.ok(bcaSource.includes('stroke={`url(#${chipAccentId})`}'));
  assert.match(css, /--bca-gold:\s*#f5c542/);
  assert.match(css, /\.bca-chip\s*\{[^}]*width:\s*2\.45rem/);
  assert.match(css, /\.bca-mastercard\s*\{[^}]*width:\s*4rem/);
});

test('kartu BCA diskalakan dengan zoom tata letak agar teks tidak buram', () => {
  // Transform scale pada bingkai 8,7 cm memperbesar raster 1x di panggung
  // beranda (11,6 cm) sehingga nomor, logo, dan wordmark terlihat buram.
  // Komponen wajib memakai zoom; transform hanya cadangan @supports.
  assert.ok(bcaSource.includes('zoom: scale'));
  assert.doesNotMatch(bcaSource, /transform:\s*`scale\(/);
  assert.match(
    css,
    /@supports not \(zoom: 1\)\s*\{\s*\.bca-card-frame\s*\{\s*transform:\s*scale\(var\(--bca-scale, 1\)\);/,
  );
});

test('panggung beranda menskalakan kartu fisik proporsional tanpa menimpa bingkai', () => {
  /*
   * Panggung beranda boleh 11,6 cm, tetapi bingkainya tetap 8,7 x 5,5 cm.
   * Sebelumnya `.bca-home-card .bca-card-frame { width: 100%; height: 100% }`
   * membuat JS scale diterapkan di atas bingkai yang sudah mengecil, sehingga
   * di 320/390 px isi kartu terpotong dan tombol keluar dari bingkai.
   */
  const homeSlot = blokAturan('.bca-home-card .bca-card-slot');
  assert.match(homeSlot, /max-width:\s*11\.6cm/);
  assert.match(homeSlot, /aspect-ratio:\s*8\.7 \/ 5\.5/);
  assert.doesNotMatch(css, /\.bca-home-card\s+\.bca-card-frame\s*\{/);

  // Komponen memperbesar hanya bila berada di panggung beranda; kartu biasa
  // tetap dibatasi 1 (tidak pernah melebihi ukuran fisik 8,7 cm).
  assert.match(bcaSource, /HOME_STAGE_SCALE\s*=\s*11\.6 \/ 8\.7/);
  assert.match(bcaSource, /closest\('\.bca-home-card'\)/);
  assert.match(bcaSource, /Math\.min\(HOME_STAGE_SCALE,\s*width \/ BCA_CARD_WIDTH_PX\)/);
  assert.match(bcaSource, /Math\.min\(1,\s*width \/ BCA_CARD_WIDTH_PX\)/);
});

test('pembayaran beranda mengurung cahaya dekoratif agar tidak ada gulir horizontal', () => {
  // Pengukuran CDP sebelumnya: scrollWidth 356/320 dan 426/390 karena
  // `.bca-home-card` punya glow `-inset-12` tanpa pemotong sumbu x.
  assert.match(
    home,
    /<section className="shell grid items-center gap-10 overflow-x-clip py-16 md:py-24 lg:grid-cols-12 lg:gap-12">/,
  );
});

test('kontainer halaman memberi ruang 8,7 cm di 360px tanpa overflow', () => {
  const shell = blokAturan('.shell');
  assert.match(shell, /padding-inline:\s*0\.75rem/);
  assert.match(
    css,
    /@media \(min-width: 640px\) \{\s*\.shell \{\s*padding-inline: clamp\(1rem, 4vw, 2\.5rem\);/,
  );
  assert.match(track, /card p-4 sm:p-6 space-y-5/);
  assert.match(track, /-mx-3\.5 sm:mx-0/);
  assert.match(track, /<BcaBankCard\s+compact/);
});

test('beranda tidak lagi memuat bagian "Alur kerja"; daftar alasan tetap <li> + <BlurFade>', () => {
  /*
   * Pemilik meminta bagian "Alur kerja / Empat langkah, tanpa drama." dihapus.
   * Tes ini menggigit bila bagian itu dikembalikan (konstanta, teks, atau
   * langkahnya), sekaligus menjaga daftar "Kenapa in.torma" tetap valid.
   */
  assert.doesNotMatch(home, /WORKFLOW_STEPS/);
  assert.doesNotMatch(home, /Alur kerja/);
  assert.doesNotMatch(home, /Empat langkah/);
  assert.doesNotMatch(home, /key=\{step\.num\}/);
  assert.doesNotMatch(home, /\bTimer\b/);

  assert.match(home, /<li key=\{reason\.title\}[^>]*>\s*<BlurFade/);
  assert.doesNotMatch(home, /<BlurFade key=\{reason\.title\}/);
});

test('garis oranye 3px di header admin dan footer sudah dihapus', () => {
  assert.doesNotMatch(footerSource, /h-\[3px\]/, 'footer tidak boleh punya garis dekoratif 3px');
  assert.doesNotMatch(footerSource, /gradient-brand/, 'footer tidak boleh memakai gradien merek sebagai garis');
  assert.doesNotMatch(adminShell, /h-\[3px\]/, 'sidebar admin tidak boleh punya garis dekoratif 3px');
  assert.doesNotMatch(
    adminShell,
    /backgroundImage:\s*'var\(--gradient-brand\)'/,
    'sidebar admin tidak boleh menyisipkan span latar gradien merek',
  );
});

test('strip statistik beranda tidak menabrakkan label dan angka di layar sempit', () => {
  /*
   * Sebelum: sel `flex items-center justify-between gap-3` membuat "1 hari"
   * menabrak "ULASAN KLIEN" pada 320/390 px. Sekarang label di ATAS angka
   * (`flex min-w-0 flex-col`), sementara elemen semantik dl/dt/dd dan
   * NumberTicker tetap dipakai.
   */
  assert.doesNotMatch(
    home,
    /flex items-center justify-between gap-3 py-3\.5 sm:py-4/,
    'sel statistik lama yang bertabrakan tidak boleh kembali',
  );
  assert.match(
    home,
    /flex min-w-0 flex-col justify-center gap-1 py-3\.5 sm:py-4/,
    'sel statistik harus menumpuk label di atas angka',
  );
  assert.match(home, /<dl\b/, 'strip statistik harus tetap memakai <dl>');
  assert.match(home, /<dt\b/, 'label statistik harus tetap <dt>');
  assert.match(home, /<dd\b/, 'angka statistik harus tetap <dd>');
  assert.ok(home.includes('<NumberTicker'), 'angka statistik harus tetap memakai NumberTicker');
});

test('scrollbar disembunyikan tanpa mematikan fungsi gulir', () => {
  // Buang komentar CSS dulu: prosa di dalam blok menyebut nama properti lama.
  const html = blokAturan('html').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(html, /scrollbar-width:\s*none/, 'Firefox/standar: scrollbar-width harus none');
  assert.match(html, /-ms-overflow-style:\s*none/, 'Edge lama: -ms-overflow-style harus none');
  assert.doesNotMatch(html, /scrollbar-gutter:\s*stable/, 'gutter: stable tidak relevan saat scrollbar tersembunyi');
  assert.doesNotMatch(html, /overflow(?:-y)?:\s*hidden/, 'html tidak boleh overflow:hidden (mematikan scroll)');

  const webkit = blokAturan('*::-webkit-scrollbar');
  assert.match(webkit, /display:\s*none/);
  assert.match(webkit, /width:\s*0/);
  assert.match(webkit, /height:\s*0/);
  assert.doesNotMatch(css, /\*::-webkit-scrollbar-thumb\s*\{/, 'aturan thumb lama harus dihapus');
  assert.doesNotMatch(css, /\*::-webkit-scrollbar-track\s*\{/, 'aturan track lama harus dihapus');
});

test('bintang rating memakai role="img" sebelum aria-label', () => {
  assert.match(
    home,
    /<span className="inline-flex items-center gap-0\.5" role="img" aria-label=\{value\.toFixed\(1\) \+ ' dari 5'\}>/,
  );
  assert.match(
    variants,
    /role="img"[\s\S]{0,160}aria-label=\{`\$\{value\.toFixed\(1\)\} dari 5`\}/,
  );
  assert.match(
    reviews,
    /role="img"[\s\S]{0,180}aria-label=\{rating \+ ' dari 5 bintang'\}/,
  );
});

test('kalender tidak memakai role grid tanpa row; tombol tanggal memakai aria-pressed', () => {
  assert.doesNotMatch(datePicker, /role="grid"/);
  assert.doesNotMatch(datePicker, /role="gridcell"/);
  assert.doesNotMatch(datePicker, /aria-selected=\{isSelected\}/);
  assert.match(datePicker, /role="group"[\s\S]{0,80}aria-label="Pilih tanggal"/);
  assert.match(datePicker, /aria-pressed=\{isSelected\}/);
  assert.match(datePicker, /onKeyDown=\{handleGridKeyDown\}/);

  assert.doesNotMatch(calendar, /role="grid"/);
  assert.match(calendar, /role="group" aria-label="Kalender jadwal selesai"/);
  assert.match(calendar, /aria-pressed=\{isSelected\}/);
});

test('lencana kategori dan chip aktif katalog tidak lagi kontras rendah', () => {
  assert.doesNotMatch(catalog, /tabular-nums opacity-60/);
  assert.match(catalog, /font-mono text-\[10px\] font-medium tabular-nums/);
  assert.doesNotMatch(catalog, /other: \{ label: 'Lainnya', color: 'var\(--brand-4\)'/);
  assert.match(catalog, /other: \{ label: 'Lainnya', color: 'var\(--text-secondary\)'/);
  assert.doesNotMatch(home, /other: \{ label: 'Lainnya', color: 'var\(--brand-4\)'/);
  assert.match(home, /other: \{ label: 'Lainnya', color: 'var\(--text-secondary\)'/);
});

test('tema terang: text-muted dan aksen di atas accent-soft lolos WCAG AA', () => {
  const terang = tokenTema(':root');
  const gelap = tokenTema('html.dark');

  assert.ok(
    kontras(terang['--text-muted'], terang['--bg-subtle']) >= 4.5,
    `text-muted di atas bg-subtle hanya ${kontras(terang['--text-muted'], terang['--bg-subtle']).toFixed(2)}:1`,
  );
  assert.ok(
    kontras(terang['--text-muted'], terang['--surface-hover']) >= 4.5,
    `text-muted di atas surface-hover hanya ${kontras(terang['--text-muted'], terang['--surface-hover']).toFixed(2)}:1`,
  );

  for (const [nama, token] of [
    ['terang', terang],
    ['gelap', gelap],
  ] as const) {
    for (const latarToken of ['--bg', '--surface', '--bg-subtle']) {
      const latar = campurRgba(token[latarToken], token['--accent-soft']);
      const rasio = kontras(token['--accent-on-soft'], latar);
      assert.ok(
        rasio >= 4.5,
        `${nama}: accent-on-soft di atas accent-soft/${latarToken} hanya ${rasio.toFixed(2)}:1`,
      );
    }
  }

  for (const selektor of ['.btn-tint', ".chip[data-active='true']", '.icon-chip']) {
    assert.match(blokAturan(selektor), /color:\s*var\(--accent-on-soft\)/);
  }
  assert.match(blokAturan('.btn-outline:hover'), /color:\s*var\(--accent-on-soft\)/);
  assert.match(blokAturan('.btn-tint'), /background:\s*var\(--accent-soft\)/);
});

test('heading pratinjau cetak tidak melompat dari h1 ke h3', () => {
  assert.doesNotMatch(printMockup, /<h3[^>]*>Pratinjau cetak<\/h3>/);
  assert.match(printMockup, /<h2[^>]*>Pratinjau cetak<\/h2>/);
});

test('rating kuning Geist: token --star kuning dan lolos kontras grafis 3:1 di dua tema', () => {
  const terang = tokenTema(':root');
  const gelap = tokenTema('html.dark');
  const kuning = (hex: string) => {
    const [r, g, b] = hexKeRgb(hex);
    // Kuning/amber: merah > hijau > biru dengan selisih cukup dari abu-abu.
    return r > g && g > b && r - b >= 60;
  };

  assert.ok(kuning(terang['--star']), `--star terang harus kuning, ditemukan ${terang['--star']}`);
  assert.ok(kuning(gelap['--star']), `--star gelap harus kuning, ditemukan ${gelap['--star']}`);

  for (const latar of ['--bg', '--surface', '--bg-subtle']) {
    const rasioTerang = kontras(terang['--star'], terang[latar]);
    assert.ok(
      rasioTerang >= 3,
      `--star terang di atas ${latar} hanya ${rasioTerang.toFixed(2)}:1 (< 3:1)`,
    );
    const rasioGelap = kontras(gelap['--star'], gelap[latar]);
    assert.ok(
      rasioGelap >= 3,
      `--star gelap di atas ${latar} hanya ${rasioGelap.toFixed(2)}:1 (< 3:1)`,
    );
  }
});

test('bintang mendukung setengah bintang di beranda, ulasan, dan varian', () => {
  /*
   * Perilaku 4.5 -> 4 penuh + 1 setengah diuji murni di star-rating.test.ts.
   * Di sini dipastikan ketiga komponen benar-benar memakai helper itu dan
   * memotong lapisan isi 50%, bukan mundur ke Math.round / `star <= rating`.
   */
  assert.match(home, /import \{ isiBintang \} from '\.\.\/\.\.\/lib\/star-rating'/);
  assert.match(home, /const isi = isiBintang\(value\)/);
  assert.match(home, /level === 0\.5 \? '50%' : '100%'/);
  assert.doesNotMatch(home, /index < Math\.round\(value\)/);

  assert.match(reviews, /import \{ isiBintang \} from '\.\.\/\.\.\/lib\/star-rating'/);
  assert.match(reviews, /const isi = isiBintang\(rating\)/);
  assert.match(reviews, /level === 0\.5 \? '50%' : '100%'/);
  assert.doesNotMatch(reviews, /star <= rating/);
  assert.match(
    reviews,
    /<StarRow rating=\{stats\.average\} size="md" \/>/,
    'rata-rata ulasan harus dikirim pecahan, bukan Math.round',
  );
  assert.doesNotMatch(reviews, /StarRow rating=\{Math\.round\(stats\.average\)\}/);
  assert.match(
    reviews,
    /block h-full rounded-full bg-\[var\(--star\)\]/,
    'bar distribusi ulasan harus memakai warna bintang kuning',
  );
  assert.doesNotMatch(reviews, /bg-\[image:var\(--gradient-warm\)\]/);

  assert.match(variants, /import \{ isiBintang \} from '\.\.\/\.\.\/lib\/star-rating'/);
  assert.match(variants, /const isi = isiBintang\(value\)/);
  assert.match(variants, /level === 0\.5 \? '50%' : '100%'/);
  assert.doesNotMatch(variants, /i < Math\.round\(value\)/);
  assert.match(variants, /<StarRow value=\{rating\} onColor="#8a5a00" offColor="#8a7458" \/>/);
});

test('nav bawah seluler memakai lima tab dan menyembunyikan diri di halaman percakapan', () => {
  assert.match(mobileNav, /grid h-\[60px\] max-w-lg grid-cols-5 items-stretch/);
  for (const href of ['/', '/katalog', '/order', '/kalkulator', '/lacak']) {
    assert.ok(mobileNav.includes(`href: '${href}'`), `tab ${href} hilang dari nav bawah`);
  }
  assert.match(mobileNav, /ariaLabel: 'Buat pesanan baru'/);
  assert.match(mobileNav, /min-h-\[44px\]/);
  assert.match(adminShell, /const menuActive = !\['orders', 'payments', 'inventory', 'messages'\]\.includes\(active\)/);
});

test('robots.txt tersedia dan valid untuk crawler', () => {
  const robots = baca('public/robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Disallow: \/admin$/m);
});
