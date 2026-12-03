import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOCKUP_PROFILES,
  artworkCheck,
  fitBox,
  formatCm,
  layoutMockup,
  mockupProfileFor,
} from './mockup';

const close = (a: number, b: number, eps = 0.01) => Math.abs(a - b) <= eps;

test('fitBox menjaga rasio dan tidak melebihi kotak', () => {
  const wide = fitBox(400, 100, 3);
  assert.ok(close(wide.w / wide.h, 3));
  assert.ok(wide.w <= 400 && wide.h <= 100);

  const tall = fitBox(100, 400, 0.5);
  assert.ok(close(tall.w / tall.h, 0.5));
  assert.ok(tall.w <= 100 && tall.h <= 400);

  assert.deepEqual(fitBox(0, 100, 1), { w: 0, h: 0 });
  assert.deepEqual(fitBox(100, 100, Number.NaN), { w: 0, h: 0 });
});

test('setiap layanan siap cetak punya profil dengan ukuran standar', () => {
  for (const [id, profile] of Object.entries(MOCKUP_PROFILES)) {
    assert.ok(profile.presets.length > 0, `${id} tanpa preset`);
    for (const [w, h] of profile.presets) {
      assert.ok(w > 0 && h > 0, `${id} preset tidak valid`);
    }
    assert.ok(profile.dpiMin < profile.dpiIdeal, `${id} dpi tidak urut`);
  }
  assert.equal(Object.keys(MOCKUP_PROFILES).length, 9);
  assert.equal(mockupProfileFor('spanduk-flexi').kind, 'banner');
  assert.equal(mockupProfileFor('kaos-dtf').kind, 'shirt');
});

test('layoutMockup tetap di dalam stage untuk setiap jenis', () => {
  const kinds = ['banner', 'poster', 'card', 'sticker', 'shirt', 'xbanner'] as const;
  for (const kind of kinds) {
    for (const ratio of [0.2, 1, 3]) {
      const l = layoutMockup(kind, 360, 300, ratio);
      assert.ok(l.outerW > 0 && l.outerH > 0, `${kind} kosong`);
      assert.ok(l.outerW <= 360 + 0.01, `${kind} melebar`);
      assert.ok(l.outerH <= 300 + 0.01, `${kind} meninggi`);
      assert.ok(l.artX >= 0 && l.artY >= 0, `${kind} keluar kiri/atas`);
      assert.ok(l.artX + l.artW <= l.outerW + 0.01, `${kind} desain keluar kanan`);
      assert.ok(l.artY + l.artH <= l.outerH + 0.01, `${kind} desain keluar bawah`);
      assert.ok(close(l.artW / l.artH, ratio, 0.02), `${kind} rasio desain berubah`);
    }
  }
});

test('artworkCheck menghitung dpi dan potongan rasio', () => {
  const profile = { dpiMin: 150, dpiIdeal: 300 };
  // 3000 px di 25,4 cm = 300 dpi, rasio sama (0% potongan).
  const pas = artworkCheck({ pxW: 3000, pxH: 2000, widthCm: 25.4, heightCm: 16.9333, profile });
  assert.equal(pas.dpi, 300);
  assert.equal(pas.cropPct, 0);
  assert.equal(pas.level, 'baik');

  // File lebih lebar dari target: sisi lebar terpotong.
  const terpotong = artworkCheck({ pxW: 200, pxH: 100, widthCm: 10, heightCm: 10, profile });
  assert.equal(terpotong.cropPct, 50);
  assert.equal(terpotong.level, 'rendah');
});

test('artworkCheck memakai ambang spanduk untuk dpi rendah', () => {
  const profile = { dpiMin: 30, dpiIdeal: 50 };
  // 3000 px di 300 cm = 25,4 dpi, di bawah minimum spanduk.
  const r = artworkCheck({ pxW: 3000, pxH: 1000, widthCm: 300, heightCm: 100, profile });
  assert.equal(r.dpi, 25);
  assert.equal(r.level, 'rendah');

  // 4000 px = 33,9 dpi dan 1500 px = 38,1 dpi: di atas minimum, di bawah ideal.
  const cukup = artworkCheck({ pxW: 4000, pxH: 1500, widthCm: 300, heightCm: 100, profile });
  assert.equal(cukup.level, 'cukup');
});

test('formatCm memakai koma desimal', () => {
  assert.equal(formatCm(300), '300');
  assert.equal(formatCm(32.9), '32,9');
  assert.equal(formatCm(Number.NaN), '-');
});
