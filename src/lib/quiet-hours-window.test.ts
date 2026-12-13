import assert from 'node:assert/strict';
import test from 'node:test';
import { isWithinQuietHours } from './quiet-hours';
import { quietHoursEnd, quietHoursEndLabel } from './quiet-hours-window';

const on = { quiet_hours_enabled: true, timezone: 'Asia/Jakarta' };
const at = (iso: string) => new Date(iso);

/** Semua kasus memakai `isWithinQuietHours` asli agar dua modul tidak menyimpang. */
const end = (iso: string, prefs: Record<string, unknown>) =>
  quietHoursEnd(at(iso), prefs, isWithinQuietHours);

test('jam tenang melewati tengah malam: selesai pagi ini, bukan besok', () => {
  // 22:00 WIB (15:00 UTC) → jam tenang 21:00–07:00 berakhir 07:00 WIB (00:00 UTC) besoknya.
  const result = end('2026-12-13T15:00:00Z', {
    ...on,
    quiet_start: '21:00',
    quiet_end: '07:00',
  });
  assert.ok(result, 'harus ada waktu selesai');
  assert.equal(result.toISOString(), '2026-12-14T00:00:00.000Z');
});

test('dini hari sebelum jam selesai: selesai HARI INI, bukan lusa', () => {
  // 03:00 WIB tanggal 14 (20:00 UTC tanggal 13) → selesai 07:00 WIB tanggal 14.
  const result = end('2026-12-13T20:00:00Z', {
    ...on,
    quiet_start: '21:00',
    quiet_end: '07:00',
  });
  assert.ok(result);
  assert.equal(result.toISOString(), '2026-12-14T00:00:00.000Z');
});

test('rentang siang hari selesai di hari yang sama', () => {
  // 13:00 WIB, jam tenang 12:00–14:00 → selesai 14:00 WIB = 07:00 UTC.
  const result = end('2026-12-13T06:00:00Z', {
    ...on,
    quiet_start: '12:00',
    quiet_end: '14:00',
  });
  assert.ok(result);
  assert.equal(result.toISOString(), '2026-12-13T07:00:00.000Z');
});

test('di luar jam tenang tidak menghasilkan waktu kirim ulang', () => {
  const result = end('2026-12-13T04:00:00Z', {
    ...on,
    quiet_start: '21:00',
    quiet_end: '07:00',
  });
  assert.equal(result, null);
});

test('jam tenang mati atau tidak valid tidak menghasilkan waktu', () => {
  assert.equal(
    end('2026-12-13T15:00:00Z', { ...on, quiet_hours_enabled: false, quiet_start: '21:00', quiet_end: '07:00' }),
    null,
  );
  assert.equal(
    end('2026-12-13T15:00:00Z', { quiet_hours_enabled: true, quiet_start: '21:00', quiet_end: '99:99' }),
    null,
  );
  // Mulai sama dengan selesai = tidak ada jam tenang.
  assert.equal(
    end('2026-12-13T15:00:00Z', { ...on, quiet_start: '21:00', quiet_end: '21:00' }),
    null,
  );
});

test('zona waktu penerima dipakai, bukan UTC server', () => {
  // 23:30 UTC = 06:30 WIB (masih jam tenang), selesai 07:00 WIB = 00:00 UTC.
  const jakarta = end('2026-12-13T23:30:00Z', {
    ...on,
    quiet_start: '21:00',
    quiet_end: '07:00',
  });
  assert.equal(jakarta?.toISOString(), '2026-12-14T00:00:00.000Z');

  // Zona yang sama sekali berbeda: 23:30 UTC = 09:30 di Tokyo → di luar jam tenang.
  const tokyo = end('2026-12-13T23:30:00Z', {
    ...on,
    timezone: 'Asia/Tokyo',
    quiet_start: '21:00',
    quiet_end: '07:00',
  });
  assert.equal(tokyo, null, 'Tokyo sudah pagi, tidak boleh ditahan');
});

test('hasil selalu SESUDAH `now` dan di luar jam tenang', () => {
  const prefs = { ...on, quiet_start: '21:00', quiet_end: '07:00' };
  for (const iso of [
    '2026-12-13T15:00:00Z',
    '2026-12-13T20:00:00Z',
    '2026-12-13T23:59:00Z',
    '2026-12-13T16:30:00Z',
  ]) {
    const now = at(iso);
    const result = quietHoursEnd(now, prefs, isWithinQuietHours);
    assert.ok(result, `${iso} harus di dalam jam tenang`);
    assert.ok(result!.getTime() > now.getTime(), `${iso}: selesai harus di masa depan`);
    assert.equal(
      isWithinQuietHours(result!, prefs),
      false,
      `${iso}: tepat di waktu selesai tidak boleh masih dihitung jam tenang`,
    );
  }
});

test('label menyebut "besok" hanya bila melewati tengah malam', () => {
  const prefs = { ...on, quiet_start: '21:00', quiet_end: '07:00' };
  const nightEnd = quietHoursEnd(at('2026-12-13T15:00:00Z'), prefs, isWithinQuietHours)!;
  assert.equal(quietHoursEndLabel(at('2026-12-13T15:00:00Z'), nightEnd, 'Asia/Jakarta'), 'besok 07.00');

  const earlyEnd = quietHoursEnd(at('2026-12-13T20:00:00Z'), prefs, isWithinQuietHours)!;
  assert.equal(quietHoursEndLabel(at('2026-12-13T20:00:00Z'), earlyEnd, 'Asia/Jakarta'), '07.00');
});
