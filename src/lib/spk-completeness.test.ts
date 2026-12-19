import test from 'node:test';
import assert from 'node:assert/strict';
import { cekKelengkapanSpk } from './spk-completeness';

const lengkap = { code: 'SPK1', customerName: 'Budi', items: [{ name: 'Stiker', qty: 10 }], deadline: '2024-01-10' };

test('SPK lengkap', () => {
  const r = cekKelengkapanSpk(lengkap);
  assert.equal(r.lengkap, true);
  assert.deepEqual(r.kurang, []);
});

test('tanpa kode', () => {
  const r = cekKelengkapanSpk({ ...lengkap, code: '' });
  assert.equal(r.lengkap, false);
  assert.ok(r.kurang.includes('kode SPK'));
});

test('tanpa item', () => {
  const r = cekKelengkapanSpk({ ...lengkap, items: [] });
  assert.equal(r.lengkap, false);
  assert.ok(r.kurang.includes('daftar item'));
});

test('item qty 0', () => {
  const r = cekKelengkapanSpk({ ...lengkap, items: [{ name: 'Stiker', qty: 0 }] });
  assert.equal(r.lengkap, false);
  assert.ok(r.kurang.includes('jumlah item'));
});

test('tanpa tenggat', () => {
  const r = cekKelengkapanSpk({ ...lengkap, deadline: null });
  assert.equal(r.lengkap, false);
  assert.ok(r.kurang.includes('tenggat'));
});
