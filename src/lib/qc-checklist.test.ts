import test from 'node:test';
import assert from 'node:assert/strict';
import { QC_CHECKLISTS, scoreQcChecklist } from './qc-checklist.ts';

test('scoreQcChecklist menandai lulus hanya bila seluruh item tercentang', () => {
  assert.ok(QC_CHECKLISTS.banner.length >= 4);
  assert.deepEqual(scoreQcChecklist(5, 5), { percent: 100, passed: true });
  assert.deepEqual(scoreQcChecklist(5, 4), { percent: 80, passed: false });
});
