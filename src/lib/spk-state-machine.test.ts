import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPK_STAGES,
  SPK_TRANSITIONS,
  canTransitionSpk,
  allowedSpkStages,
  isSpkStage,
  legacyToSpk,
} from './spk-state-machine';

test('canTransitionSpk: jalur maju utama', () => {
  assert.equal(canTransitionSpk('draft', 'admin_review'), true);
  assert.equal(canTransitionSpk('admin_review', 'invoiced'), true);
  assert.equal(canTransitionSpk('invoiced', 'paid'), true);
  assert.equal(canTransitionSpk('paid', 'designer_final_check'), true);
  assert.equal(canTransitionSpk('designer_final_check', 'production'), true);
  assert.equal(canTransitionSpk('production', 'qc'), true);
  assert.equal(canTransitionSpk('qc', 'pickup'), true);
  assert.equal(canTransitionSpk('pickup', 'done'), true);
});

test('canTransitionSpk: pembatalan dari tahap mana pun sebelum done', () => {
  for (const s of SPK_STAGES) {
    if (s === 'done' || s === 'cancelled') continue;
    assert.equal(canTransitionSpk(s, 'cancelled'), true, s);
  }
});

test('canTransitionSpk: lompatan tidak diizinkan', () => {
  assert.equal(canTransitionSpk('draft', 'paid'), false);
  assert.equal(canTransitionSpk('production', 'done'), false);
  assert.equal(canTransitionSpk('done', 'draft'), false);
});

test('canTransitionSpk: nilai tidak valid', () => {
  assert.equal(canTransitionSpk('foo', 'draft'), false);
  assert.equal(canTransitionSpk('draft', 'bar'), false);
});

test('allowedSpkStages menyertakan diri sendiri', () => {
  assert.ok(allowedSpkStages('draft').includes('draft'));
});

test('legacyToSpk pemetaan', () => {
  assert.equal(legacyToSpk('menunggu'), 'admin_review');
  assert.equal(legacyToSpk('selesai'), 'done');
  assert.equal(legacyToSpk('batal'), 'cancelled');
});

test('isSpkStage', () => {
  assert.equal(isSpkStage('draft'), true);
  assert.equal(isSpkStage('nope'), false);
});
