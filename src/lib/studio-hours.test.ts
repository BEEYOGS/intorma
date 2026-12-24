import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudioStatus, SINGKAWANG_SCHEDULE } from './studio-hours.ts';

test('jadwal mencakup 7 hari dengan Minggu tutup', () => {
  assert.equal(SINGKAWANG_SCHEDULE.length, 7);
  const sunday = SINGKAWANG_SCHEDULE.find((d) => d.dayIndex === 0);
  assert.ok(sunday);
  assert.equal(sunday.openHour, null);
});

test('status buka pada hari kerja jam 10:00 WIB (03:00 UTC)', () => {
  const wednesday10Wib = new Date('2026-12-23T03:00:00Z');
  const status = getStudioStatus(wednesday10Wib);
  assert.equal(status.isOpen, true);
  assert.equal(status.dayLabel, 'Rabu');
  assert.equal(status.wibTimeLabel, '10:00 WIB');
});

test('status tutup sebelum jam buka Senin 06:30 WIB', () => {
  const monEarly = new Date('2026-12-20T23:30:00Z');
  const status = getStudioStatus(monEarly);
  assert.equal(status.isOpen, false);
  assert.match(status.nextOpenLabel, /Hari ini, 08:00 WIB/);
});

test('status tutup Sabtu malam mengarah ke Senin 08:00 WIB', () => {
  const satNight = new Date('2026-12-26T12:00:00Z'); // Sabtu 19:00 WIB
  const status = getStudioStatus(satNight);
  assert.equal(status.isOpen, false);
  assert.match(status.nextOpenLabel, /Senin, 08:00 WIB/);
});
