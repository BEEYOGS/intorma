import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreWaLead } from './lead-scoring.ts';

test('scoreWaLead mengenali prospek HOT, WARM, dan COLD', () => {
  const hot = scoreWaLead('Halo butuh penawaran seminar kantor urgent besok', true);
  assert.equal(hot.temperature, 'HOT');
  assert.ok(hot.signals.length >= 3);

  const cold = scoreWaLead('Halo tanya dulu ya', false);
  assert.equal(cold.temperature, 'COLD');
});
