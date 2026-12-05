import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOCKUP_PROFILES,
  artPlacementTransform,
  artworkCheck,
  fitBox,
  formatCm,
  layoutMockup,
  mockupProfileFor,
  normalizeArtPlacement,
  nudgeArtPlacement,
  shirtLayout,
  shirtPrintAreaCm,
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

test('penempatan desain dibatasi, tahan nilai rusak, dan menghasilkan transform CSS', () => {
  assert.deepEqual(normalizeArtPlacement(null), {
    xPct: 0,
    yPct: 0,
    scale: 1,
    rotation: 0,
    fit: 'cover',
  });
  const clean = normalizeArtPlacement({
    xPct: 999,
    yPct: Number.NaN,
    scale: 9,
    rotation: -400,
    fit: 'contain',
  });
  assert.equal(clean.xPct, 90);
  assert.equal(clean.yPct, 0);
  assert.equal(clean.scale, 2.5);
  assert.equal(clean.rotation, -180);
  assert.equal(clean.fit, 'contain');
  assert.match(artPlacementTransform(clean), /translate\(90%, 0%\) rotate\(-180deg\) scale\(2\.5\)/);
});

test('menggeser desain tetap di dalam area cetak yang aman', () => {
  const moved = nudgeArtPlacement(
    { xPct: 80, yPct: 0, scale: 1, rotation: 0, fit: 'cover' },
    40,
    -300,
  );
  assert.equal(moved.xPct, 90);
  assert.equal(moved.yPct, -90);
});

test('setiap layanan siap cetak punya profil dengan ukuran standar', () => {
  for (const [id, profile] of Object.entries(MOCKUP_PROFILES)) {
    assert.ok(profile.presets.length > 0, `${id} tanpa preset`);
    for (const [w, h] of profile.presets) {
      assert.ok(w > 0 && h > 0, `${id} preset tidak valid`);
    }
    assert.ok(profile.dpiMin < profile.dpiIdeal, `${id} dpi tidak urut`);
  }
  assert.equal(Object.keys(MOCKUP_PROFILES).length, 10);
  assert.equal(mockupProfileFor('spanduk-flexi').kind, 'banner');
  assert.equal(mockupProfileFor('kaos-dtf').kind, 'shirt');
  assert.equal(mockupProfileFor('id-card').kind, 'idcard');
  assert.deepEqual(mockupProfileFor('id-card').presets[0], [8.6, 5.4]);
});

test('layoutMockup tetap di dalam stage untuk setiap jenis', () => {
  const kinds = ['banner', 'poster', 'card', 'sticker', 'xbanner', 'idcard'] as const;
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

test('layout id card CR80 mengikuti rasio kartu dan tidak melebar', () => {
  const landscape = layoutMockup('idcard', 360, 300, 8.6 / 5.4);
  const portrait = layoutMockup('idcard', 360, 300, 5.4 / 8.6);
  assert.equal(landscape.artX, 0);
  assert.equal(landscape.artY, 0);
  assert.ok(close(landscape.artW / landscape.artH, 8.6 / 5.4, 0.01));
  assert.ok(close(portrait.artW / portrait.artH, 5.4 / 8.6, 0.01));
  assert.ok(portrait.outerH > portrait.outerW);
});

test('shirtLayout mengikuti ukuran kaos dan tetap di dalam stage', () => {
  const sizes = ['s', 'm', 'l', 'xl', 'xxl', 'xxxl'];
  for (const view of ['depan', 'belakang'] as const) {
    for (const size of sizes) {
      const area = shirtPrintAreaCm(size, view);
      const l = shirtLayout(360, 300, { size, view, artWCm: area.w, artHCm: area.h });
      assert.ok(l.outerW <= 360 && l.outerH <= 300, `${size} ${view} keluar stage`);
      assert.ok(close(l.artW / l.artH, area.w / area.h, 0.02), `${size} ${view} rasio berubah`);
      assert.ok(close(l.artX * 2 + l.artW, l.outerW, 0.5), `${size} ${view} desain tidak di tengah`);
      // Desain harus di bawah kerah dan berhenti di atas hem (214 dari 220 satuan).
      assert.ok(l.artY > 0 && l.artY + l.artH <= (l.outerH * 214) / 220, `${size} ${view} lewat hem`);
    }
  }

  // Skala tetap: kaos S lebih kecil dari XXXL di layar.
  const s = shirtLayout(360, 300, { size: 's', view: 'depan', artWCm: 25.4, artHCm: 33 });
  const xxxl = shirtLayout(360, 300, { size: 'xxxl', view: 'depan', artWCm: 25.4, artHCm: 33 });
  assert.ok(s.outerW < xxxl.outerW && s.outerH < xxxl.outerH);
  // Desain yang sama tetap sama ukurannya di layar (cm tetap).
  assert.ok(close(s.artW, xxxl.artW));
});

test('shirtPrintAreaCm memakai area DTF per ukuran dan tampak', () => {
  assert.deepEqual(shirtPrintAreaCm('m', 'depan'), { w: 25.4, h: 33 });
  assert.deepEqual(shirtPrintAreaCm('xxxl', 'depan'), { w: 30.5, h: 38.1 });
  assert.ok(shirtPrintAreaCm('m', 'belakang').h > shirtPrintAreaCm('m', 'depan').h);
  // Ukuran tidak dikenal memakai M.
  assert.deepEqual(shirtPrintAreaCm('xyz', 'depan'), shirtPrintAreaCm('m', 'depan'));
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

test('kaos oversized lebih lebar dari reguler pada ukuran yang sama', () => {
  const reguler = shirtLayout(320, 300, { size: 'l', view: 'depan', artWCm: 30, artHCm: 35 });
  const oversized = shirtLayout(320, 300, { size: 'l', view: 'depan', oversized: true, artWCm: 30, artHCm: 35 });
  assert.ok(oversized.outerW > reguler.outerW);
  assert.ok(oversized.outerH > reguler.outerH);
});
