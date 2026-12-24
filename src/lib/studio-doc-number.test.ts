import test from 'node:test';
import assert from 'node:assert/strict';
import { formatStudioDocNumber } from './studio-doc-number.ts';

test('formatStudioDocNumber menghasilkan format INV/INT/YYYYMM/XXXX', () => {
  const d = new Date('2026-12-24T00:00:00Z');
  assert.equal(formatStudioDocNumber('INV', 7, d), 'INV/INT/202612/0007');
  assert.equal(formatStudioDocNumber('SPK', 42, d), 'SPK/INT/202612/0042');
});
