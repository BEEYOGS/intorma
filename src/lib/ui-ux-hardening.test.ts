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

test('daftar workflow dan alasan di beranda memakai <li> sebagai anak langsung', () => {
  assert.match(home, /<li key=\{step\.num\}[^>]*>\s*<BlurFade/);
  assert.doesNotMatch(home, /<BlurFade key=\{step\.num\}/);
  assert.match(home, /<li key=\{reason\.title\}[^>]*>\s*<BlurFade/);
  assert.doesNotMatch(home, /<BlurFade key=\{reason\.title\}/);
});

test('rating bintang memakai role="img" sebelum aria-label', () => {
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

test('robots.txt tersedia dan valid untuk crawler', () => {
  const robots = baca('public/robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Disallow: \/admin$/m);
});
