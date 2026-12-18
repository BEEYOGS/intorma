/**
 * Tes template stiker: berkas template adalah masukan tidak tepercaya
 * (bisa dari mesin lain, versi lama, atau disunting tangan), jadi yang diuji
 * bukan hanya "bisa dibaca" tetapi juga bahwa nilai berbahaya TIDAK lolos.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATE_KIND,
  TEMPLATE_VERSION,
  buatTemplate,
  muatTemplate,
  namaBerkasTemplate,
  susunPengaturan,
} from './template';
import type { StickerSettings } from './tipe';
import { buatPengaturanAwal } from '../../pages/admin/stiker/awal';

const awal = buatPengaturanAwal();

function ubah(patch: Partial<StickerSettings>): StickerSettings {
  return { ...awal, ...patch };
}

test('bolak-balik: template yang disimpan bisa dimuat kembali utuh', () => {
  const settings = ubah({
    fontId: 'geist-bold',
    shape: 'circle',
    baseFontSizePt: 22,
    canvasColor: '#111111',
    textColor: '#fafafa',
    outlineWidthMm: 0.4,
    pdfCanvasMode: 'text-only',
    layout: { ...awal.layout, gapMm: 3, stickerWidthMm: 55, stickerHeightMm: 22, customCols: 4 },
  });
  const template = buatTemplate(settings, 'Undangan A6 hitam');
  assert.equal(template.kind, TEMPLATE_KIND);
  assert.equal(template.version, TEMPLATE_VERSION);
  assert.equal(template.name, 'Undangan A6 hitam');

  const hasil = muatTemplate(JSON.stringify(template), awal);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.deepEqual(hasil.template.settings, settings);
  assert.equal(hasil.peringatan.length, 0);
});

test('berkas bukan JSON / bukan template INTORMA ditolak dengan pesan jelas', () => {
  const bukanJson = muatTemplate('{ini bukan json', awal);
  assert.equal(bukanJson.ok, false);
  if (!bukanJson.ok) assert.match(bukanJson.error, /JSON/);

  const bukanTemplate = muatTemplate(JSON.stringify({ hello: 'world' }), awal);
  assert.equal(bukanTemplate.ok, false);
  if (!bukanTemplate.ok) assert.match(bukanTemplate.error, /bukan template stiker/);

  const larik = muatTemplate('[1,2,3]', awal);
  assert.equal(larik.ok, false);
});

test('template dari versi yang lebih baru ditolak, bukan dimuat setengah-setengah', () => {
  const masaDepan = {
    ...buatTemplate(awal, 'masa depan'),
    version: TEMPLATE_VERSION + 1,
  };
  const hasil = muatTemplate(JSON.stringify(masaDepan), awal);
  assert.equal(hasil.ok, false);
  if (!hasil.ok) assert.match(hasil.error, /lebih baru/);
});

test('template versi lama tetap terpakai dengan peringatan', () => {
  const lama = {
    kind: TEMPLATE_KIND,
    version: 1,
    name: 'lama',
    createdAt: '2026-01-01T00:00:00.000Z',
    settings: { fontId: 'geist-medium' },
  };
  const hasil = muatTemplate(JSON.stringify(lama), awal);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  assert.equal(hasil.template.settings.fontId, 'geist-medium');
  // Kolom yang hilang diisi bawaan, bukan `undefined`.
  assert.equal(hasil.template.settings.layout.stickerWidthMm, awal.layout.stickerWidthMm);
  assert.ok(
    hasil.peringatan.some((p) => /Font tidak dikenal|Tata letak hilang/.test(p)),
    'kolom yang hilang dilaporkan',
  );
});

test('nilai berbahaya tidak lolos: warna url() ditolak, ukuran tidak terhingga diklem', () => {
  const jahat = {
    kind: TEMPLATE_KIND,
    version: 1,
    name: 'x'.repeat(500),
    createdAt: '',
    settings: {
      canvasColor: 'url(javascript:alert(1))',
      textColor: 'red',
      outlineColor: '#ABCDEF',
      baseFontSizePt: 99999,
      cornerRadiusMm: 'bukan angka',
      outlineWidthMm: -5,
      shape: 'bintang',
      fontId: 'comic-sans',
      pdfCanvasMode: 'mode-aneh',
      layout: {
        stickerWidthMm: 1e12,
        stickerHeightMm: -40,
        gapMm: 999,
        customCols: 0.4,
        customRows: 1e9,
        orientation: 'miring',
      },
    },
  };
  const hasil = muatTemplate(JSON.stringify(jahat), awal);
  assert.equal(hasil.ok, true);
  if (!hasil.ok) return;
  const s = hasil.template.settings;

  assert.equal(s.canvasColor, awal.canvasColor, 'url(...) harus diganti warna bawaan');
  assert.equal(s.textColor, 'red', 'nama warna sederhana boleh');
  assert.equal(s.outlineColor, '#ABCDEF');
  assert.ok(s.baseFontSizePt <= 200, 'ukuran font diklem');
  assert.equal(s.outlineWidthMm, 0, 'nilai negatif diklem ke 0');
  assert.equal(s.cornerRadiusMm, awal.cornerRadiusMm, 'bukan angka memakai bawaan');
  assert.equal(s.shape, awal.shape, 'bentuk tak dikenal memakai bawaan');
  assert.equal(s.fontId, awal.fontId);
  assert.equal(s.pdfCanvasMode, awal.pdfCanvasMode);
  assert.ok(s.layout.stickerWidthMm <= 2000);
  assert.equal(s.layout.stickerHeightMm, 5, 'batas bawah ukuran 5 mm');
  assert.equal(s.layout.gapMm, 100);
  assert.equal(s.layout.customCols, 1);
  assert.equal(s.layout.customRows, 200);
  assert.equal(s.layout.orientation, 'portrait');
  assert.ok(hasil.template.name.length <= 60, 'nama dipotong');
});

test('susunPengaturan menerima masukan bukan objek tanpa melempar', () => {
  for (const mentah of [null, undefined, 42, 'teks', [], true]) {
    const { settings } = susunPengaturan(mentah, awal);
    assert.deepEqual(settings, awal);
  }
});

test('nama berkas template aman untuk sistem berkas', () => {
  assert.equal(namaBerkasTemplate('Undangan A6 hitam'), 'template-stiker-undangan-a6-hitam.json');
  assert.equal(namaBerkasTemplate('  '), 'template-stiker-tanpa-nama.json');
  assert.ok(!/[\\/:*?"<>|]/.test(namaBerkasTemplate('a/b:c*d?e"f<g>h|i')));
});
