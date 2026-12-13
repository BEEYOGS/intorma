/**
 * Jam tenang (quiet hours) untuk notifikasi push.
 *
 * Aturannya sederhana tetapi mudah salah: rentang jam tenang boleh melewati
 * tengah malam (mis. 21:00 → 07:00), dan zona waktunya harus zona pengguna,
 * bukan zona server. Vercel berjalan di UTC, jadi memakai jam server akan
 * membuat "jam tenang" meleset 7 jam untuk pelanggan di WIB.
 */

export const DEFAULT_TIMEZONE = 'Asia/Jakarta';
export const DEFAULT_QUIET_START = '21:00';
export const DEFAULT_QUIET_END = '07:00';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** `HH:MM` 24 jam yang valid, atau `null`. */
export function parseClock(value: unknown): { hour: number; minute: number } | null {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(HHMM);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function isValidTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    // Zona tidak dikenal akan melempar RangeError.
    new Intl.DateTimeFormat('en-GB', { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

/** Jam dan menit lokal pada zona tertentu. */
function localClock(now: Date, timeZone: string): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    // `hour12: false` di sebagian environment menghasilkan "24" untuk tengah malam.
    return { hour: hour % 24, minute };
  } catch {
    return { hour: now.getUTCHours(), minute: now.getUTCMinutes() };
  }
}

/**
 * Apakah `now` berada di dalam jam tenang.
 *
 * - Rentang biasa (07:00 → 21:00) memakai 07:00 ≤ t < 21:00.
 * - Rentang melewati tengah malam (21:00 → 07:00) memakai t ≥ 21:00 atau t < 07:00.
 * - Jam mulai sama dengan jam selesai berarti **tidak ada** jam tenang, bukan
 *   "sepanjang hari" — itu jebakan yang membuat push mati diam-diam.
 */
export function isWithinQuietHours(
  now: Date,
  prefs: {
    quiet_hours_enabled?: boolean;
    quiet_start?: string;
    quiet_end?: string;
    timezone?: string;
  },
): boolean {
  if (!prefs.quiet_hours_enabled) return false;
  const start = parseClock(prefs.quiet_start ?? DEFAULT_QUIET_START);
  const end = parseClock(prefs.quiet_end ?? DEFAULT_QUIET_END);
  if (!start || !end) return false;

  const startMin = start.hour * 60 + start.minute;
  const endMin = end.hour * 60 + end.minute;
  if (startMin === endMin) return false;

  const timeZone = isValidTimezone(prefs.timezone) ? prefs.timezone.trim() : DEFAULT_TIMEZONE;
  const { hour, minute } = localClock(now, timeZone);
  const nowMin = hour * 60 + minute;

  return startMin < endMin
    ? nowMin >= startMin && nowMin < endMin
    : nowMin >= startMin || nowMin < endMin;
}

/** Normalisasi masukan klien menjadi preferensi jam tenang yang aman. */
export function sanitizeQuietHours(patch: {
  quiet_hours_enabled?: unknown;
  quiet_start?: unknown;
  quiet_end?: unknown;
  timezone?: unknown;
}): {
  quiet_hours_enabled?: boolean;
  quiet_start?: string;
  quiet_end?: string;
  timezone?: string;
} {
  const next: {
    quiet_hours_enabled?: boolean;
    quiet_start?: string;
    quiet_end?: string;
    timezone?: string;
  } = {};
  if (typeof patch.quiet_hours_enabled === 'boolean') {
    next.quiet_hours_enabled = patch.quiet_hours_enabled;
  }
  if (parseClock(patch.quiet_start)) next.quiet_start = String(patch.quiet_start).trim();
  if (parseClock(patch.quiet_end)) next.quiet_end = String(patch.quiet_end).trim();
  if (isValidTimezone(patch.timezone)) next.timezone = String(patch.timezone).trim();
  return next;
}

/** Label ringkas untuk UI, mis. "21.00–07.00". */
export function quietHoursLabel(start: string, end: string): string {
  const s = parseClock(start);
  const e = parseClock(end);
  if (!s || !e) return '';
  const fmt = (c: { hour: number; minute: number }) =>
    `${String(c.hour).padStart(2, '0')}.${String(c.minute).padStart(2, '0')}`;
  return `${fmt(s)}–${fmt(e)}`;
}
