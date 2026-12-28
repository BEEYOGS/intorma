/**
 * Rekap absensi per periode payroll (fungsi murni, tanpa I/O).
 *
 * - Event dikelompokkan per hari kalender WIB (UTC+7), bukan UTC.
 * - Koreksi absensi yang disetujui (`approved`) dengan `original_event_id`
 *   menggugurkan event aslinya agar koreksi tidak dihitung ganda.
 * - Jadwal yang dipakai adalah jadwal aktif karyawan saat rekap dihitung
 *   (riwayat perubahan jadwal belum disimpan per tanggal).
 * - Rekap bersifat informatif untuk preview payroll: tidak mengubah nominal
 *   upah, hanya melaporkan kehadiran, keterlambatan, pulang awal, dan hari
 *   yang belum absen pulang.
 */

export type AttendanceRecapEventType = 'clock_in' | 'clock_out' | 'break_start' | 'break_end';

export interface AttendanceRecapEvent {
  id?: string;
  employee_id: string;
  event_type: AttendanceRecapEventType;
  event_at: string;
}

export interface AttendanceRecapAdjustment {
  original_event_id?: string | null;
  status?: string;
}

export interface AttendanceRecapSchedule {
  shiftStartTime: string;
  shiftEndTime: string;
  lateToleranceMinutes: number;
}

export interface AttendanceRecap {
  presentDays: number;
  lateDays: number;
  lateMinutes: number;
  earlyLeaveDays: number;
  earlyLeaveMinutes: number;
  missingClockOutDays: number;
  breakMinutes: number;
  netWorkMinutes: number;
}

const WIB_OFFSET_MS = 7 * 3600_000;

/** Tanggal kalender WIB (YYYY-MM-DD) untuk sebuah timestamp ISO. */
export function wibDateOf(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function parseHhMm(value: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ''));
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

function wibMinuteOfDay(iso: string): number {
  const dt = new Date(Date.parse(iso));
  return ((dt.getUTCHours() + 7) % 24) * 60 + dt.getUTCMinutes();
}

export function emptyAttendanceRecap(): AttendanceRecap {
  return {
    presentDays: 0,
    lateDays: 0,
    lateMinutes: 0,
    earlyLeaveDays: 0,
    earlyLeaveMinutes: 0,
    missingClockOutDays: 0,
    breakMinutes: 0,
    netWorkMinutes: 0,
  };
}

export function summarizeAttendancePeriod(input: {
  periodKey: string;
  employeeId: string;
  events: AttendanceRecapEvent[];
  approvedAdjustments?: AttendanceRecapAdjustment[];
  schedule: AttendanceRecapSchedule;
}): AttendanceRecap {
  const recap = emptyAttendanceRecap();
  if (!/^\d{4}-\d{2}$/.test(input.periodKey)) return recap;

  const superseded = new Set<string>();
  for (const adj of input.approvedAdjustments ?? []) {
    if (adj.status === 'approved' && adj.original_event_id) superseded.add(adj.original_event_id);
  }

  const byDate = new Map<string, AttendanceRecapEvent[]>();
  for (const ev of input.events) {
    if (ev.employee_id !== input.employeeId) continue;
    if (ev.id && superseded.has(ev.id)) continue;
    const ms = Date.parse(ev.event_at);
    if (!Number.isFinite(ms)) continue;
    const date = wibDateOf(ev.event_at);
    if (!date.startsWith(`${input.periodKey}-`)) continue;
    const list = byDate.get(date) ?? [];
    list.push(ev);
    byDate.set(date, list);
  }

  const shiftStartMin = parseHhMm(input.schedule.shiftStartTime);
  const shiftEndMin = parseHhMm(input.schedule.shiftEndTime);

  for (const [, dayEvents] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const ordered = [...dayEvents].sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
    const firstIn = ordered.find((ev) => ev.event_type === 'clock_in');
    if (!firstIn) continue;
    recap.presentDays += 1;

    const late = Math.max(0, wibMinuteOfDay(firstIn.event_at) - shiftStartMin);
    recap.lateMinutes += late;
    if (late > input.schedule.lateToleranceMinutes) recap.lateDays += 1;

    let activeBreakStart: number | null = null;
    let breakMs = 0;
    for (const ev of ordered) {
      const t = Date.parse(ev.event_at);
      if (ev.event_type === 'break_start') {
        if (activeBreakStart === null) activeBreakStart = t;
      } else if (ev.event_type === 'break_end') {
        if (activeBreakStart !== null) {
          breakMs += Math.max(0, t - activeBreakStart);
          activeBreakStart = null;
        }
      } else if (ev.event_type === 'clock_out') {
        if (activeBreakStart !== null) {
          breakMs += Math.max(0, t - activeBreakStart);
          activeBreakStart = null;
        }
      }
    }
    const dayBreakMinutes = Math.round(breakMs / 60_000);
    recap.breakMinutes += dayBreakMinutes;

    const outs = ordered.filter((ev) => ev.event_type === 'clock_out');
    const lastOut = outs[outs.length - 1];
    if (!lastOut) {
      recap.missingClockOutDays += 1;
      continue;
    }

    const early = Math.max(0, shiftEndMin - wibMinuteOfDay(lastOut.event_at));
    if (early > 0) {
      recap.earlyLeaveDays += 1;
      recap.earlyLeaveMinutes += early;
    }

    const grossMinutes = Math.max(
      0,
      Math.round((Date.parse(lastOut.event_at) - Date.parse(firstIn.event_at)) / 60_000),
    );
    recap.netWorkMinutes += Math.max(0, grossMinutes - dayBreakMinutes);
  }

  return recap;
}
