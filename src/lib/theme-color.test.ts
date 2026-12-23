import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveThemeColor } from './theme-color';

test('warna konkret dikembalikan apa adanya', () => {
  assert.equal(resolveThemeColor('#ff0000'), '#ff0000');
  assert.equal(resolveThemeColor('rgb(1 2 3)'), 'rgb(1 2 3)');
  assert.equal(resolveThemeColor('  #abcdef  '), '#abcdef');
});

test('tanpa DOM, var() memakai fallback inline lalu default', () => {
  // Tes berjalan di Node: tidak ada document/getComputedStyle.
  assert.equal(resolveThemeColor('var(--accent)', '#123456'), '#123456');
  assert.equal(resolveThemeColor('var(--accent, #654321)', '#123456'), '#654321');
  assert.equal(resolveThemeColor('var(--accent)'), '#fafafa');
});

test('nilai kosong memakai fallback', () => {
  assert.equal(resolveThemeColor('', '#111111'), '#111111');
  assert.equal(resolveThemeColor('   ', '#222222'), '#222222');
});

test('var() bersarang atau rusak tidak ditebak', () => {
  // Bukan pola var(--nama) sederhana: dikembalikan apa adanya agar tidak diam-diam salah warna.
  assert.equal(resolveThemeColor('var(--a, var(--b))', '#000000'), 'var(--a, var(--b))');
});
