import test from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeAttendancePeriod,
  wibDateOf,
  type AttendanceRecapEvent,
  type AttendanceRecapSchedule,
} from './attendance-recap';

const schedule: AttendanceRecapSchedule = {
  shiftStartTime: '08:00',
  shiftEndTime: '17:00',
  lateToleranceMinutes: 10,
};

function ev(
  id: string,
  employee_id: string,
  event_type: AttendanceRecapEvent['event_type'],
  event_at: string,
): AttendanceRecapEvent {
  return { id, employee_id, event_type, event_at };
}

test('wibDateOf mengelompokkan timestamp UTC ke tanggal kalender WIB', () => {
  assert.equal(wibDateOf('2026-11-30T16:59:59.000Z'), '2026-11-30');
  assert.equal(wibDateOf('2026-11-30T17:00:00.000Z'), '2026-12-01');
  assert.equal(wibDateOf('2026-12-01T17:30:00.000Z'), '2026-12-02');
  assert.equal(wibDateOf('bukan-tanggal'), '');
});

test('rekap menghitung hari hadir, istirahat, lembur hadir, pulang awal, dan jam kerja bersih', () => {
  const events: AttendanceRecapEvent[] = [
    // Hari 1 (2026-12-01 WIB): masuk 08:00, break 10:00-11:30, pulang 17:00.
    ev('d1-in', 'e1', 'clock_in', '2026-12-01T01:00:00.000Z'),
    ev('d1-bs', 'e1', 'break_start', '2026-12-01T03:00:00.000Z'),
    ev('d1-be', 'e1', 'break_end', '2026-12-01T04:30:00.000Z'),
    ev('d1-out', 'e1', 'clock_out', '2026-12-01T10:00:00.000Z'),
    // Hari 2 (2026-12-02 WIB): masuk 08:15 (telat 15 > toleransi 10), pulang 16:30 (pulang awal 30).
    ev('d2-in', 'e1', 'clock_in', '2026-12-02T01:15:00.000Z'),
    ev('d2-out', 'e1', 'clock_out', '2026-12-02T09:30:00.000Z'),
  ];
  const r = summarizeAttendancePeriod({
    periodKey: '2026-12',
    employeeId: 'e1',
    events,
    schedule,
  });
  assert.deepEqual(r, {
    presentDays: 2,
    lateDays: 1,
    lateMinutes: 15,
    earlyLeaveDays: 1,
    earlyLeaveMinutes: 30,
    missingClockOutDays: 0,
    breakMinutes: 90,
    netWorkMinutes: 450 + 495,
  });
});

test('keterlambatan dalam toleransi tidak dihitung sebagai hari telat', () => {
  const r = summarizeAttendancePeriod({
    periodKey: '2026-12',
    employeeId: 'e1',
    events: [
      ev('in', 'e1', 'clock_in', '2026-12-03T01:05:00.000Z'), // 08:05 WIB
      ev('out', 'e1', 'clock_out', '2026-12-03T10:00:00.000Z'),
    ],
    schedule,
  });
  assert.equal(r.lateDays, 0);
  assert.equal(r.lateMinutes, 5);
  assert.equal(r.earlyLeaveDays, 0);
});

test('hari tanpa clock_out ditandai belum absen pulang dan tidak menambah jam kerja', () => {
  const r = summarizeAttendancePeriod({
    periodKey: '2026-12',
    employeeId: 'e1',
    events: [ev('in', 'e1', 'clock_in', '2026-12-04T01:00:00.000Z')],
    schedule,
  });
  assert.equal(r.presentDays, 1);
  assert.equal(r.missingClockOutDays, 1);
  assert.equal(r.netWorkMinutes, 0);
});

test('koreksi disetujui menggugurkan event asli; koreksi ditolak tidak', () => {
  const events: AttendanceRecapEvent[] = [
    ev('orig', 'e1', 'clock_in', '2026-12-05T01:00:00.000Z'), // 08:00 WIB (tepat waktu)
    ev('adj', 'e1', 'clock_in', '2026-12-05T01:30:00.000Z'), // 08:30 WIB (telat 30)
    ev('out', 'e1', 'clock_out', '2026-12-05T10:00:00.000Z'),
  ];
  const replaced = summarizeAttendancePeriod({
    periodKey: '2026-12',
    employeeId: 'e1',
    events,
    approvedAdjustments: [{ status: 'approved', original_event_id: 'orig' }],
    schedule,
  });
  assert.equal(replaced.lateDays, 1);
  assert.equal(replaced.lateMinutes, 30);

  const notReplaced = summarizeAttendancePeriod({
    periodKey: '2026-12',
    employeeId: 'e1',
    events,
    approvedAdjustments: [{ status: 'rejected', original_event_id: 'orig' }],
    schedule,
  });
  assert.equal(notReplaced.lateDays, 0);
  assert.equal(notReplaced.lateMinutes, 0);
});

test('rekap memisahkan karyawan dan periode serta mengabaikan timestamp/tanggal tidak valid', () => {
  const events: AttendanceRecapEvent[] = [
    ev('nov', 'e1', 'clock_in', '2026-11-30T16:59:00.000Z'), // 2026-11-30 23:59 WIB -> di luar Desember
    ev('dec-early', 'e1', 'clock_in', '2026-11-30T17:30:00.000Z'), // 2026-12-01 00:30 WIB -> masuk
    ev('dec-out', 'e1', 'clock_out', '2026-12-01T01:00:00.000Z'), // 08:00 WIB
    ev('other-emp', 'e2', 'clock_in', '2026-12-01T01:00:00.000Z'),
    ev('bad', 'e1', 'clock_in', 'bukan-tanggal'),
  ];
  const r = summarizeAttendancePeriod({ periodKey: '2026-12', employeeId: 'e1', events, schedule });
  assert.equal(r.presentDays, 1);
  assert.equal(r.missingClockOutDays, 0);
  // Masuk 00:30 WIB dianggap lebih awal dari 08:00 (late 0) dan pulang 08:00 -> pulang awal 9 jam.
  assert.equal(r.lateMinutes, 0);
  assert.equal(r.earlyLeaveDays, 1);
  assert.equal(r.earlyLeaveMinutes, 540);
  assert.equal(r.netWorkMinutes, 450);
});
