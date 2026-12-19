import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPickup,
  emptyPickup,
  normalizePickup,
  pickupError,
  pickupStatus,
  remainingPickup,
  type PickupRecord,
} from './pickup';

test('emptyPickup mulai dari 0 dan riwayat kosong', () => {
  assert.deepEqual(emptyPickup(), { handed: 0, history: [] });
});

test('applyPickup menambah riwayat dan menaikkan handed', () => {
  const result = applyPickup(emptyPickup(), 3, 10, 'admin', 'batch 1');
  assert.equal(typeof result, 'object');
  const record = result as { handed: number; history: { qty: number }[] };
  assert.equal(record.handed, 3);
  assert.equal(record.history.length, 1);
  assert.equal(record.history[0].qty, 3);
});

test('applyPickup bertahap tidak melebihi total', () => {
  const first = applyPickup(emptyPickup(), 4, 10, 'admin', '') as PickupRecord;
  const second = applyPickup(first, 6, 10, 'admin', '') as PickupRecord;
  assert.equal(second.handed, 10);
  const third = applyPickup(second, 1, 10, 'admin', '');
  assert.equal(typeof third, 'string');
});

test('applyPickup menolak qty 0 atau negatif', () => {
  assert.equal(applyPickup(emptyPickup(), 0, 10, 'admin', ''), 'Jumlah yang diserahkan harus lebih dari 0.');
  assert.equal(applyPickup(emptyPickup(), -2, 10, 'admin', ''), 'Jumlah yang diserahkan harus lebih dari 0.');
});

test('applyPickup menolak tanpa aktor', () => {
  assert.equal(applyPickup(emptyPickup(), 2, 10, '', ''), 'Petugas penyerahan wajib diketahui.');
});

test('remainingPickup tidak pernah negatif', () => {
  const record = { handed: 12, history: [] };
  assert.equal(remainingPickup(record, 10), 0);
});

test('pickupStatus mengenal belum/sebagian/lengkap', () => {
  assert.equal(pickupStatus(emptyPickup(), 10), 'belum');
  assert.equal(pickupStatus({ handed: 4, history: [] }, 10), 'sebagian');
  assert.equal(pickupStatus({ handed: 10, history: [] }, 10), 'lengkap');
});

test('normalizePickup memulihkan riwayat rusak dan menjumlahkan handed', () => {
  const record = normalizePickup({ handed: 0, history: [{ qty: 2 }, { qty: 'x' }, null] });
  assert.equal(record.handed, 2);
  assert.equal(record.history.length, 1);
});

test('applyPickup tidak memutasi input', () => {
  const input = { handed: 1, history: [{ qty: 1, at: 'a', by: 'b', note: '' }] };
  const snapshot = JSON.stringify(input);
  applyPickup(input, 1, 5, 'admin', '');
  assert.equal(JSON.stringify(input), snapshot);
});
