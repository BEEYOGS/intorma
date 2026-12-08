import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuickDate, presetRange, rangeLabel } from './date-filter';

test('tanggal cepat ddmmyy dibaca sesuai contoh spesifikasi', () => {
  assert.equal(parseQuickDate('051226'), '2026-12-05');
  assert.equal(parseQuickDate('5/12/26'), '2026-12-05');
  assert.equal(parseQuickDate('05-12-2026'), '2026-12-05');
  assert.equal(parseQuickDate('2026-12-05'), '2026-12-05');
});

test('tanggal tidak valid ditolak, bukan digeser diam-diam', () => {
  assert.equal(parseQuickDate('310226'), null, '31 Februari tidak ada');
  assert.equal(parseQuickDate('320126'), null, '32 Januari tidak ada');
  assert.equal(parseQuickDate('abc'), null);
  assert.equal(parseQuickDate(''), null);
});

test('empat digit dianggap tanggal bulan tahun berjalan', () => {
  assert.equal(parseQuickDate('0512', new Date(2026, 5, 1)), '2026-12-05');
});

test('preset hari ini dan kemarin memakai satu tanggal', () => {
  const today = new Date(2026, 11, 5);
  assert.deepEqual(presetRange('hari-ini', today), { from: '2026-12-05', to: '2026-12-05' });
  assert.deepEqual(presetRange('kemarin', today), { from: '2026-12-04', to: '2026-12-04' });
});

test('minggu ini mulai Senin dan berakhir hari ini', () => {
  const range = presetRange('minggu-ini', new Date(2026, 11, 5));
  assert.equal(range.to, '2026-12-05');
  assert.equal(new Date(`${range.from}T00:00:00`).getDay(), 1);
  assert.ok(range.from <= range.to);
});

test('preset bulan ini dan tahun lalu memakai batas yang benar', () => {
  const today = new Date(2026, 11, 5);
  assert.deepEqual(presetRange('bulan-ini', today), { from: '2026-12-01', to: '2026-12-05' });
  assert.deepEqual(presetRange('tahun-lalu', today), { from: '2025-01-01', to: '2025-12-31' });
});

test('label rentang terbaca singkat', () => {
  assert.equal(rangeLabel('', ''), '');
  assert.equal(rangeLabel('2026-12-05', '2026-12-05'), '05/12/26');
  assert.equal(rangeLabel('2026-12-01', '2026-12-05'), '01/12/26 – 05/12/26');
  assert.equal(rangeLabel('2026-12-01', ''), 'sejak 01/12/26');
});
