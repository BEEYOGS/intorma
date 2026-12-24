import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSpineText } from './spine-text.ts';

test('validateSpineText menolak teks pada punggung < 5 mm dan memberi batas pt untuk yang tebal', () => {
  assert.equal(validateSpineText(3.5).canPrintText, false);
  const ok = validateSpineText(8);
  assert.equal(ok.canPrintText, true);
  assert.ok(ok.maxFontPt >= 16);
});
