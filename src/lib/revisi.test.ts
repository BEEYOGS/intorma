import test from 'node:test';
import assert from 'node:assert/strict';
import { buatPermintaanRevisi, validasiAlasan, revisiTerbuka, resolveRevisi } from './revisi';

test('buat permintaan revisi', () => {
  const r = buatPermintaanRevisi({ id: 'rv1', orderCode: 'ORD1', alasan: 'warna meleset', dimintaOleh: 'admin' });
  assert.equal(r.status, 'open');
  assert.equal(r.alasan, 'warna meleset');
});

test('alasan kosong throws', () => {
  assert.throws(() => buatPermintaanRevisi({ id: 'rv1', orderCode: 'ORD1', alasan: '   ', dimintaOleh: 'admin' }));
});

test('validasiAlasan', () => {
  assert.equal(validasiAlasan('ok'), false);
  assert.equal(validasiAlasan('cukup panjang'), true);
});

test('resolveRevisi', () => {
  const r = buatPermintaanRevisi({ id: 'rv1', orderCode: 'ORD1', alasan: 'warna meleset', dimintaOleh: 'admin' });
  const resolved = resolveRevisi(r);
  assert.equal(resolved.status, 'resolved');
});

test('revisiTerbuka', () => {
  const r = buatPermintaanRevisi({ id: 'rv1', orderCode: 'ORD1', alasan: 'warna meleset', dimintaOleh: 'admin' });
  const resolved = resolveRevisi(r);
  assert.equal(revisiTerbuka([r, resolved]).length, 1);
});
