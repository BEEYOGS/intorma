import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDesignerCanvas,
  DESIGNER_APPS,
  DESIGNER_CANVAS_PRESETS,
  generateDesignerPalette,
  isAllowedEmbedUrl,
} from './designer-engine.ts';

test('computeDesignerCanvas menghitung bleed, safe area, dan pixel DPI dengan presisi', () => {
  const res = computeDesignerCanvas({ widthCm: 9, heightCm: 5.5, bleedMm: 3, safeMm: 4, dpi: 300 });
  assert.equal(res.canvasWidthCm, 9.6);
  assert.equal(res.canvasHeightCm, 6.1);
  assert.equal(res.safeWidthCm, 8.2);
  assert.equal(res.safeHeightCm, 4.7);
  assert.ok(res.pixelWidth > 1100 && res.pixelHeight > 700);
});

test('generateDesignerPalette menghasilkan 6 warna harmonis lengkap dengan CMYK & kontras', () => {
  const palette = generateDesignerPalette('#f97316');
  assert.equal(palette.length, 6);
  assert.equal(palette[0].hex, '#f97316');
  assert.match(palette[0].cmykLabel, /^C\d+ M\d+ Y\d+ K\d+$/);
  assert.ok(palette[0].contrastOnDark > 4);
});

test('isAllowedEmbedUrl hanya mengizinkan HTTPS dari daftar app embeddable', () => {
  assert.ok(DESIGNER_APPS.length >= 10);
  assert.ok(DESIGNER_CANVAS_PRESETS.length >= 5);
  assert.equal(isAllowedEmbedUrl('https://www.photopea.com/'), true);
  assert.equal(isAllowedEmbedUrl('https://excalidraw.com/'), true);
  assert.equal(isAllowedEmbedUrl('http://www.photopea.com/'), false);
  assert.equal(isAllowedEmbedUrl('https://evil.example.com/'), false);
});
