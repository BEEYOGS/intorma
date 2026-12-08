import assert from 'node:assert/strict';
import test from 'node:test';
import { relativeTimeLabel } from './live-time';
import { tanggal } from './format';

const BASE = new Date('2026-03-10T10:00:00+07:00').getTime();

test('waktu relatif memakai label baru saja untuk detik awal', () => {
  assert.equal(relativeTimeLabel(new Date(BASE - 30_000).toISOString(), BASE), 'baru saja');
  assert.equal(relativeTimeLabel(new Date(BASE + 120_000).toISOString(), BASE), 'baru saja');
});

test('waktu relatif membulatkan menit, jam, dan hari', () => {
  assert.equal(relativeTimeLabel(new Date(BASE - 6 * 60_000).toISOString(), BASE), '6 mnt lalu');
  assert.equal(relativeTimeLabel(new Date(BASE - 3 * 3_600_000).toISOString(), BASE), '3 jam lalu');
  assert.equal(relativeTimeLabel(new Date(BASE - 2 * 86_400_000).toISOString(), BASE), '2 hr lalu');
});

test('waktu relatif lebih dari sepekan memakai tanggal lengkap', () => {
  const iso = new Date(BASE - 8 * 86_400_000).toISOString();
  assert.equal(relativeTimeLabel(iso, BASE), tanggal(iso));
});

test('waktu relatif aman untuk nilai kosong atau tidak valid', () => {
  assert.equal(relativeTimeLabel(null, BASE), '-');
  assert.equal(relativeTimeLabel('bukan-tanggal', BASE), '-');
});