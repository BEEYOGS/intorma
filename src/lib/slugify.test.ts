import test from 'node:test';
import assert from 'node:assert/strict';
import { slugifyId } from './slugify';

test('slugifyId menormalkan spasi, simbol, huruf besar, dan aksen', () => {
  assert.equal(slugifyId('Spanduk Flexi China 280gr!'), 'spanduk-flexi-china-280gr');
  assert.equal(slugifyId('  Kaos DTF / Sablon  '), 'kaos-dtf-sablon');
  assert.equal(slugifyId('Stiker Café & Label'), 'stiker-cafe-label');
  assert.equal(slugifyId('---'), '');
});
