import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deadlineBadgeInfo } from './format';

const NOW = Date.UTC(2026, 11, 4, 3, 0, 0);
const isoFromOffset = (ms: number) => new Date(NOW + ms).toISOString();

test('badge tenggat menampilkan hitung mundur menit dan jam', () => {
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(30_000), 'dikerjakan', NOW), {
    label: 'Sisa 1 mnt',
    tone: 'soon',
  });
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(4 * 3_600_000 + 12 * 60_000), 'menunggu', NOW), {
    label: 'Sisa 4 j 12 m',
    tone: 'soon',
  });
});

test('badge tenggat memakai hari untuk tenggat yang lebih jauh', () => {
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(2 * 86_400_000 + 4 * 3_600_000), 'dikerjakan', NOW), {
    label: 'Sisa 2 hr 4 j',
    tone: 'ok',
  });
});

test('badge tenggat menandai keterlambatan secara ringkas', () => {
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(-(2 * 3_600_000 + 15 * 60_000)), 'dikerjakan', NOW), {
    label: 'Terlambat 2 j 15 m',
    tone: 'overdue',
  });
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(-(3 * 86_400_000 + 2 * 3_600_000)), 'revisi', NOW), {
    label: 'Terlambat 3 hr 2 j',
    tone: 'overdue',
  });
});

test('badge tenggat baru lewat tetap terasa manusiawi', () => {
  assert.deepEqual(deadlineBadgeInfo(isoFromOffset(-30_000), 'menunggu', NOW), {
    label: 'Baru saja lewat tenggat',
    tone: 'overdue',
  });
});

test('badge tenggat tidak tampil untuk status final atau nilai tidak valid', () => {
  assert.equal(deadlineBadgeInfo(isoFromOffset(3_600_000), 'selesai', NOW), null);
  assert.equal(deadlineBadgeInfo(isoFromOffset(3_600_000), 'batal', NOW), null);
  assert.equal(deadlineBadgeInfo(null, 'dikerjakan', NOW), null);
  assert.equal(deadlineBadgeInfo('bukan-tanggal', 'dikerjakan', NOW), null);
});
