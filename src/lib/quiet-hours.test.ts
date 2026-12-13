import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  DEFAULT_TIMEZONE,
  isWithinQuietHours,
  isValidTimezone,
  parseClock,
  quietHoursLabel,
  sanitizeQuietHours,
} from './quiet-hours';

/** Bangun Date dari jam lokal zona tertentu (WIB = UTC+7, tanpa DST). */
function jakarta(hour: number, minute = 0): Date {
  return new Date(Date.UTC(2026, 0, 15, hour - 7, minute, 0));
}

test('rentang biasa: 07.00–21.00', () => {
  const prefs = {
    quiet_hours_enabled: true,
    quiet_start: '07:00',
    quiet_end: '21:00',
    timezone: 'Asia/Jakarta',
  };
  assert.equal(isWithinQuietHours(jakarta(8), prefs), true);
  assert.equal(isWithinQuietHours(jakarta(12), prefs), true);
  assert.equal(isWithinQuietHours(jakarta(6, 59), prefs), false);
  assert.equal(isWithinQuietHours(jakarta(22), prefs), false);
});

test('rentang melewati tengah malam: 21.00–07.00', () => {
  const prefs = {
    quiet_hours_enabled: true,
    quiet_start: '21:00',
    quiet_end: '07:00',
    timezone: 'Asia/Jakarta',
  };
  assert.equal(isWithinQuietHours(jakarta(23), prefs), true);
  assert.equal(isWithinQuietHours(jakarta(2), prefs), true);
  assert.equal(isWithinQuietHours(jakarta(6, 59), prefs), true);
  assert.equal(isWithinQuietHours(jakarta(7), prefs), false);
  assert.equal(isWithinQuietHours(jakarta(20, 59), prefs), false);
});

test('batas inklusif di awal, eksklusif di akhir', () => {
  const prefs = {
    quiet_hours_enabled: true,
    quiet_start: '21:00',
    quiet_end: '07:00',
    timezone: 'Asia/Jakarta',
  };
  assert.equal(isWithinQuietHours(jakarta(21), prefs), true, 'tepat mulai = tenang');
  assert.equal(isWithinQuietHours(jakarta(7), prefs), false, 'tepat selesai = tidak tenang');
});

test('zona waktu dihormati, bukan jam server', () => {
  // 15 Jan 2026 19:00 UTC = 02:00 WIB keesokan harinya.
  const now = new Date(Date.UTC(2026, 0, 15, 19, 0));
  assert.equal(
    isWithinQuietHours(now, {
      quiet_hours_enabled: true,
      quiet_start: '21:00',
      quiet_end: '07:00',
      timezone: 'Asia/Jakarta',
    }),
    true,
    'pukul 02.00 WIB harus tenang',
  );
  assert.equal(
    isWithinQuietHours(now, {
      quiet_hours_enabled: true,
      quiet_start: '21:00',
      quiet_end: '07:00',
      timezone: 'UTC',
    }),
    false,
    'pukul 19.00 UTC tidak tenang',
  );
});

test('mulai sama dengan selesai berarti TIDAK ada jam tenang', () => {
  // Jebakan: kalau dibaca sebagai "sepanjang hari", push akan mati diam-diam.
  const prefs = {
    quiet_hours_enabled: true,
    quiet_start: '09:00',
    quiet_end: '09:00',
    timezone: 'Asia/Jakarta',
  };
  assert.equal(isWithinQuietHours(jakarta(9), prefs), false);
  assert.equal(isWithinQuietHours(jakarta(23), prefs), false);
});

test('dimatikan selalu lolos', () => {
  assert.equal(
    isWithinQuietHours(jakarta(23), {
      quiet_hours_enabled: false,
      quiet_start: '21:00',
      quiet_end: '07:00',
    }),
    false,
  );
});

test('zona tidak valid & jam rusak tidak membuat notifikasi tertahan', () => {
  assert.equal(
    isWithinQuietHours(jakarta(23), {
      quiet_hours_enabled: true,
      quiet_start: 'bukan-jam',
      quiet_end: '07:00',
    }),
    false,
  );
  assert.equal(
    isWithinQuietHours(jakarta(23), {
      quiet_hours_enabled: true,
      quiet_start: '21:00',
      quiet_end: '07:00',
      timezone: 'Bukan/Zona',
    }),
    true,
    'zona tidak dikenal jatuh ke default, bukan melempar',
  );
});

test('parseClock menolak nilai di luar jangkauan', () => {
  assert.deepEqual(parseClock('21:30'), { hour: 21, minute: 30 });
  assert.deepEqual(parseClock('00:00'), { hour: 0, minute: 0 });
  assert.equal(parseClock('24:00'), null);
  assert.equal(parseClock('7:00'), null);
  assert.equal(parseClock('21:60'), null);
  assert.equal(parseClock(null), null);
  assert.equal(parseClock(2130), null);
});

test('isValidTimezone', () => {
  assert.equal(isValidTimezone('Asia/Jakarta'), true);
  assert.equal(isValidTimezone('UTC'), true);
  assert.equal(isValidTimezone('Bukan/Zona'), false);
  assert.equal(isValidTimezone(''), false);
  assert.equal(isValidTimezone(undefined), false);
});

test('sanitizeQuietHours membuang nilai rusak tanpa mengubah yang valid', () => {
  assert.deepEqual(
    sanitizeQuietHours({
      quiet_hours_enabled: true,
      quiet_start: '22:15',
      quiet_end: '99:99',
      timezone: 'Nope/Zone',
    }),
    { quiet_hours_enabled: true, quiet_start: '22:15' },
  );
});

test('default dipakai saat preferensi kosong', () => {
  assert.equal(DEFAULT_TIMEZONE, 'Asia/Jakarta');
  assert.equal(quietHoursLabel(DEFAULT_QUIET_START, DEFAULT_QUIET_END), '21.00–07.00');
});
