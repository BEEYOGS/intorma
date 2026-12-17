/**
 * Tes penyesuaian teks stiker cerdas (port `utils/smartTextFit.ts` repo
 * stiker-nama-generator ke in.torma).
 *
 * Semua nama SINTETIS. Metrik lebar memakai berkas font Geist yang sama dengan
 * ekspor PDF/SVG supaya aturannya diuji dengan angka nyata, bukan perkiraan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import { PT_TO_MM } from './tata-letak';
import {
  cleanStickerText,
  daftarkanFontStiker,
  fitStickerText,
  kosongkanCacheUkur,
  ukurLebarTeksMm,
} from './fit-teks';
import type { FontMetrik } from './fit-teks';
import type { StickerItem } from './tipe';

const berkasFont = join(process.cwd(), 'public', 'fonts', 'Geist-SemiBold.ttf');
const bufFont = readFileSync(berkasFont);
const fontAsli = opentype.parse(
  bufFont.buffer.slice(bufFont.byteOffset, bufFont.byteOffset + bufFont.byteLength),
);
const metrikSemiBold = fontAsli as unknown as FontMetrik;

daftarkanFontStiker('geist-semibold', metrikSemiBold);

function item(teks: string): StickerItem {
  return { id: 'uji', rawText: teks, editedText: teks, originalIndex: 0 };
}

function ukur(teks: string, fontId = 'geist-semibold', pt = 14): number {
  return ukurLebarTeksMm(teks, fontId, pt);
}

test('cleanStickerText merapikan spasi tanpa mengubah kapitalisasi asli', () => {
  assert.equal(cleanStickerText('  Nadia   Contoh\tSatu  '), 'Nadia Contoh Satu');
  assert.equal(cleanStickerText('Nadia\nContoh\r\nSatu'), 'Nadia Contoh Satu');
  assert.equal(cleanStickerText('Nadia\u00A0Contoh'), 'Nadia Contoh');
  assert.equal(cleanStickerText('Nadia Contoh, S.Kom.'), 'Nadia Contoh, S.Kom.');
  assert.equal(cleanStickerText('   '), '');
});

test('pengukuran tanpa font terdaftar memakai perkiraan yang konsisten (linear terhadap ukuran pt)', () => {
  assert.equal(ukurLebarTeksMm('', 'geist-regular', 14), 0);
  const lebar14 = ukur('Nadia Contoh Satu', 'geist-regular', 14);
  const lebar28 = ukur('Nadia Contoh Satu', 'geist-regular', 28);
  const harapan = 'Nadia Contoh Satu'.length * 14 * 0.52 * PT_TO_MM;
  assert.ok(Math.abs(lebar14 - harapan) < 1e-9, `perkiraan 14 pt: ${lebar14} vs ${harapan}`);
  assert.ok(Math.abs(lebar28 - lebar14 * 2) < 1e-9, 'dua kali ukuran = dua kali lebar');
  /* Kunci cache dibulatkan 0,01 pt: 14,001 sama dengan 14,00; 14,01 berbeda. */
  assert.equal(ukur('Nadia Contoh Satu', 'geist-regular', 14.001), lebar14);
  assert.ok(ukur('Nadia Contoh Satu', 'geist-regular', 14.01) > lebar14);
});

test('font terdaftar: lebar = metrik opentype.js x PT_TO_MM, cache dibersihkan dengan benar', () => {
  kosongkanCacheUkur();
  const teks = 'Nadia Contoh Satu';
  const harapan = metrikSemiBold.getAdvanceWidth(teks, 14) * PT_TO_MM;
  const terukur = ukur(teks);
  assert.ok(Math.abs(terukur - harapan) < 1e-12, `terukur ${terukur}, harapan ${harapan}`);
  assert.ok(terukur > 10 && terukur < 52, 'nama pendek muat di area aman 52 mm');

  /* Pengukuran kedua mengambil dari cache nilai yang sama. */
  assert.equal(ukur(teks), terukur);
  kosongkanCacheUkur();
  assert.equal(ukur(teks), terukur);

  /* Font yang dilepas kembali memakai perkiraan kanvas/panjang teks. */
  daftarkanFontStiker('geist-bold', metrikSemiBold);
  const lebarFontTiruan = ukur(teks, 'geist-bold', 14);
  daftarkanFontStiker('geist-bold', null);
  const lebarPerkiraan = ukur(teks, 'geist-bold', 14);
  assert.equal(lebarFontTiruan, terukur);
  assert.notEqual(lebarPerkiraan, lebarFontTiruan);
});

test('nama pendek muat satu baris pada ukuran dasar tanpa peringatan', () => {
  const r = fitStickerText(item('Nadia Contoh Satu'), 'geist-semibold', 14, 52, 24);
  assert.equal(r.fitStrategy, 'single-base');
  assert.equal(r.isWarning, false);
  assert.equal(r.warningReason, undefined);
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].text, 'Nadia Contoh Satu');
  assert.equal(r.lines[0].fontSizePt, 14);
  assert.ok(Math.abs(r.lines[0].widthMm - ukur('Nadia Contoh Satu')) < 1e-9);
  assert.equal(r.item.editedText, 'Nadia Contoh Satu', 'item asli tidak diubah');
});

test('nama terlalu lebar untuk 1 baris diperkecil bertahap 0,25 pt sampai muat (>= 9,5 pt)', () => {
  const teks = 'Salsa Contoh Tiga & Istri';
  assert.ok(ukur(teks, 'geist-semibold', 14) > 52, 'prasyarat: tidak muat di 14 pt');
  const r = fitStickerText(item(teks), 'geist-semibold', 14, 52, 24, false);
  assert.equal(r.fitStrategy, 'single-scaled');
  assert.equal(r.isWarning, false);
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].text, teks);
  assert.equal(r.lines[0].fontSizePt, 12.5);
  assert.ok(r.lines[0].widthMm <= 52, `lebar ${r.lines[0].widthMm} harus <= 52 mm`);
  assert.ok(r.lines[0].widthMm > 50, 'masih memanfaatkan area aman');
});

test('keterangan pasangan (& Istri/& Suami) pecah ke baris ke-2 bila satu baris tidak muat di 9,5 pt', () => {
  const r = fitStickerText(item('Keluarga Contoh Lima sekeluarga'), 'geist-semibold', 14, 52, 24);
  assert.equal(r.fitStrategy, 'two-line-partner');
  assert.equal(r.isWarning, false);
  assert.deepEqual(
    r.lines.map((l) => l.text),
    ['Keluarga Contoh Lima', 'sekeluarga'],
  );
  assert.deepEqual(
    r.lines.map((l) => l.fontSizePt),
    [14, 13],
  );
  assert.ok(r.lines.every((l) => l.fontSizePt >= 9.5));
  assert.ok(r.lines.every((l) => l.widthMm <= 52));

  /* "& Suami" pada nama yang sesungguhnya muat 1 baris tetap tidak dipaksa pecah. */
  const suami = fitStickerText(item('Bagas Contoh Empat & Suami'), 'geist-semibold', 14, 52, 24, false);
  assert.equal(suami.fitStrategy, 'single-scaled');
  assert.equal(suami.lines.length, 1);
  assert.equal(suami.lines[0].fontSizePt, 10.25);
});

test('opsi partnerOnSecondLine memaksa keterangan pasangan ke baris ke-2 walau muat satu baris', () => {
  for (const [teks, kiri, kanan] of [
    ['Salsa Contoh Tiga & Istri', 'Salsa Contoh Tiga', '& Istri'],
    ['Bagas Contoh Empat & Suami', 'Bagas Contoh Empat', '& Suami'],
  ] as const) {
    const r = fitStickerText(item(teks), 'geist-semibold', 14, 52, 24, true);
    assert.equal(r.fitStrategy, 'two-line-partner', teks);
    assert.equal(r.isWarning, false, teks);
    assert.deepEqual(r.lines.map((l) => l.text), [kiri, kanan], teks);
    assert.deepEqual(r.lines.map((l) => l.fontSizePt), [14, 13], teks);
    assert.ok(r.lines.every((l) => l.widthMm <= 52), teks);
    assert.ok(r.lines[1].fontSizePt <= r.lines[0].fontSizePt, 'baris pasangan <= baris nama');
  }

  /* Tanpa opsi paksa, nama yang sama diselesaikan sebagai satu baris diperkecil. */
  const salsa = fitStickerText(item('Salsa Contoh Tiga & Istri'), 'geist-semibold', 14, 52, 24, false);
  assert.equal(salsa.fitStrategy, 'single-scaled');
  assert.equal(salsa.lines[0].fontSizePt, 12.5);
});

test('nama panjang tanpa pasangan dipecah paling banyak dua baris dengan strategi two-line-name', () => {
  const r = fitStickerText(
    item('Nadia Contoh Wicaksana Pratama'),
    'geist-semibold',
    14,
    52,
    24,
  );
  assert.equal(r.fitStrategy, 'two-line-name');
  assert.equal(r.isWarning, false);
  assert.deepEqual(
    r.lines.map((l) => l.text),
    ['Nadia Contoh', 'Wicaksana Pratama'],
  );
  assert.deepEqual(
    r.lines.map((l) => l.fontSizePt),
    [14, 14],
  );
  assert.ok(r.lines.every((l) => l.widthMm <= 52));

  /* Nama yang lebih panjang tetap dipecah dua baris ideal dengan font diturunkan. */
  const lebihPanjang = fitStickerText(
    item('Raden Contoh Delapan Wicaksana Pratama'),
    'geist-semibold',
    14,
    52,
    24,
  );
  assert.equal(lebihPanjang.fitStrategy, 'two-line-name');
  assert.equal(lebihPanjang.isWarning, false);
  assert.equal(lebihPanjang.lines.length, 2);
  assert.equal(lebihPanjang.lines[0].fontSizePt, lebihPanjang.lines[1].fontSizePt);
  assert.ok(lebihPanjang.lines[0].fontSizePt < 14 && lebihPanjang.lines[0].fontSizePt >= 9.5);
});

test('kata tunggal sangat panjang: pecah dua baris gagal, font turun di bawah 9,5 pt dan diberi peringatan', () => {
  const teks = 'Wicaksanawardhanakusumawardhana';
  const r = fitStickerText(item(teks), 'geist-semibold', 14, 52, 24);
  assert.equal(r.fitStrategy, 'two-line-fallback');
  assert.equal(r.isWarning, true);
  assert.equal(r.lines.length, 1, 'tanpa spasi tidak bisa dipecah secara alami');
  assert.equal(r.lines[0].text, teks);
  assert.equal(r.lines[0].fontSizePt, 8);
  assert.ok(r.lines[0].widthMm <= 52);
  assert.match(r.warningReason ?? '', /9\.5 pt/);
  assert.match(r.warningReason ?? '', /52 mm/);

  /* Melebihi batas mutlak 6,5 pt: tetap di 6,5 pt + peringatan overflow. */
  const ekstrem = 'Wicaksanawardhanakusumawardhanapratamakusumawardhana';
  const r2 = fitStickerText(item(ekstrem), 'geist-semibold', 14, 52, 24);
  assert.equal(r2.fitStrategy, 'two-line-fallback');
  assert.equal(r2.isWarning, true);
  assert.equal(r2.lines.length, 1);
  assert.equal(r2.lines[0].fontSizePt, 6.5);
  assert.ok(r2.lines[0].widthMm > 52);
  assert.match(r2.warningReason ?? '', /Teks sangat panjang/);
});

test('kalimat panjang dipecah dua baris jatuh ke ukuran minimum dengan peringatan jujur', () => {
  const teks = 'Nama Sangat Panjang Sekali Untuk Diuji Coba Agar Pecah Dua Baris';
  const r = fitStickerText(item(teks), 'geist-semibold', 14, 52, 24);
  assert.equal(r.fitStrategy, 'two-line-fallback');
  assert.equal(r.isWarning, true);
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines.map((l) => l.text).join(' '), teks, 'tidak ada kata yang hilang');
  assert.ok(r.lines.every((l) => l.widthMm <= 52));
  assert.ok(r.lines.every((l) => l.fontSizePt < 9.5));
  assert.match(r.warningReason ?? '', /8\.5 pt/);
});

test('teks kosong / spasi saja menghasilkan nol baris tanpa peringatan', () => {
  for (const teks of ['', '   ', '\t\n']) {
    const r = fitStickerText(item(teks), 'geist-semibold', 14, 52, 24);
    assert.deepEqual(r.lines, []);
    assert.equal(r.fitStrategy, 'single-base');
    assert.equal(r.isWarning, false);
    assert.equal(r.warningReason, undefined);
  }
});

test('tinggi area aman membatasi ukuran font dan tetap memicu peringatan bila < 9,5 pt', () => {
  /* Tinggi 6 mm: batas 1 baris = floor((6 / (PT_TO_MM*1,1))*4)/4 = 15,25 pt. */
  const pendek = fitStickerText(item('Nadia Contoh Satu'), 'geist-semibold', 36, 52, 6);
  assert.equal(pendek.fitStrategy, 'single-base');
  assert.equal(pendek.lines[0].fontSizePt, 15.25);
  assert.ok(pendek.lines[0].widthMm <= 52);

  /* Dua baris pada tinggi 6 mm dibatasi 7,25 pt, sehingga wajib ada peringatan. */
  const pasangan = fitStickerText(
    item('Keluarga Contoh Lima sekeluarga'),
    'geist-semibold',
    36,
    52,
    6,
    true,
  );
  assert.equal(pasangan.fitStrategy, 'two-line-partner');
  assert.equal(pasangan.isWarning, true);
  assert.deepEqual(pasangan.lines.map((l) => l.fontSizePt), [7.25, 7.25]);
  assert.match(pasangan.warningReason ?? '', /7\.25 pt/);
});

test('ukuran dasar besar (36 pt) diselesaikan dengan memperkecil ke ukuran yang muat', () => {
  const r = fitStickerText(item('Nadia Contoh Satu'), 'geist-semibold', 36, 52, 24);
  assert.equal(r.fitStrategy, 'single-scaled');
  assert.equal(r.isWarning, false);
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].fontSizePt, 16.5);
  assert.ok(r.lines[0].widthMm <= 52);
});

test('font berbeda (Regular/Medium/SemiBold/Bold) memakai bobot terdaftar masing-masing', () => {
  /* Tanpa mendaftarkan Bold, perkiraan panjang teks sama untuk semua font;
     setelah didaftarkan, metrik aslinya yang dipakai. */
  const teks = 'Nadia Contoh Satu';
  kosongkanCacheUkur();
  daftarkanFontStiker('geist-bold', null);
  const perkiraan = ukur(teks, 'geist-bold', 14);
  daftarkanFontStiker('geist-bold', metrikSemiBold);
  const nyata = ukur(teks, 'geist-bold', 14);
  assert.notEqual(perkiraan, nyata);
  assert.equal(nyata, ukur(teks, 'geist-semibold', 14));
  daftarkanFontStiker('geist-bold', null);
});
