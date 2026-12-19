import test from 'node:test';
import assert from 'node:assert/strict';
import { validasiPickup, ringkasPickup } from './pickup-audit';

test('pickup parsial valid', () => {
  const r = validasiPickup({ total: 10, diserahkan: 4, sisa: 6, final: false });
  assert.equal(r.ok, true);
});

test('pickup final valid', () => {
  const r = validasiPickup({ total: 10, diserahkan: 10, sisa: 0, final: true });
  assert.equal(r.ok, true);
});

test('diserahkan melebihi total', () => {
  const r = validasiPickup({ total: 10, diserahkan: 12, sisa: -2, final: false });
  assert.equal(r.ok, false);
});

test('sisa tidak konsisten', () => {
  const r = validasiPickup({ total: 10, diserahkan: 4, sisa: 5, final: false });
  assert.equal(r.ok, false);
});

test('flag final tidak konsisten', () => {
  const r = validasiPickup({ total: 10, diserahkan: 10, sisa: 0, final: false });
  assert.equal(r.ok, false);
});

test('ringkasPickup', () => {
  assert.match(ringkasPickup({ total: 10, diserahkan: 10, sisa: 0, final: true }), /FINAL/);
});
