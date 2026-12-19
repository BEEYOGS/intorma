import test from 'node:test';
import assert from 'node:assert/strict';
import { buatRework, transisiRework, reworkTerbuka, hitungReworkPerOrder, isStatusRework } from './rework';

test('buat rework status open', () => {
  const r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'warna meleset' });
  assert.equal(r.status, 'open');
  assert.equal(r.riwayat.length, 1);
});

test('transisi open -> in_progress -> done', () => {
  let r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  r = transisiRework(r, 'in_progress');
  assert.equal(r.status, 'in_progress');
  r = transisiRework(r, 'done');
  assert.equal(r.status, 'done');
  assert.equal(r.riwayat.length, 3);
});

test('status tidak valid throws', () => {
  const r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  assert.throws(() => transisiRework(r, 'foo' as any));
});

test('reworkTerbuka', () => {
  let r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  r = transisiRework(r, 'done');
  const list = [r, buatRework({ id: 'r2', orderCode: 'ORD2', alasan: 'y' })];
  assert.equal(reworkTerbuka(list).length, 1);
});

test('hitungReworkPerOrder', () => {
  const list = [
    buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' }),
    buatRework({ id: 'r2', orderCode: 'ORD1', alasan: 'y' }),
  ];
  const h = hitungReworkPerOrder(list);
  assert.equal(h.ORD1, 2);
});

test('isStatusRework', () => {
  assert.equal(isStatusRework('open'), true);
  assert.equal(isStatusRework('nope'), false);
});
