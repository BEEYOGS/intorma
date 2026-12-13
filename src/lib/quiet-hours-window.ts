/**
 * Kapan jam tenang *berakhir* — dipakai UI dan antrean kirim ulang.
 *
 * `isWithinQuietHours` hanya menjawab "sekarang di dalam atau di luar". UI perlu
 * kalimat yang lebih manusiawi ("Push ditahan sampai 07.00"), dan antrean perlu
 * tahu kapan harus mengirim ulang. Keduanya butuh perhitungan yang sama, jadi
 * ditaruh di satu tempat alih-alih diduplikasi dan menyimpang.
 *
 * Zona waktu adalah zona penerima, bukan zona server (lihat catatan di
 * `quiet-hours.ts`). Vercel berjalan di UTC.
 */
import { DEFAULT_TIMEZONE, isValidTimezone, parseClock } from './quiet-hours';

export interface QuietPrefs {
  quiet_hours_enabled?: boolean;
  quiet_start?: string;
  quiet_end?: string;
  timezone?: string;
}

/** Bagian tanggal/jam pada zona tertentu. */
function partsInZone(now: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    return {
      year: pick('year'),
      month: pick('month'),
      day: pick('day'),
      hour: pick('hour') % 24,
      minute: pick('minute'),
    };
  } catch {
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
      hour: now.getUTCHours(),
      minute: now.getUTCMinutes(),
    };
  }
}

/** Selisih offset zona terhadap UTC pada saat tertentu, dalam menit. */
function zoneOffsetMinutes(now: Date, timeZone: string): number {
  const p = partsInZone(now, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  // Bulatkan ke menit supaya selisih detik tidak memengaruhi hasil.
  const utc = Math.floor(now.getTime() / 60_000) * 60_000;
  return Math.round((asUtc - utc) / 60_000);
}

/**
 * Waktu (UTC) ketika jam tenang penerima berakhir, bila `now` sedang di dalamnya.
 *
 * Mengembalikan `null` bila jam tenang mati, konfigurasinya tidak valid, atau
 * `now` sudah di luar rentang. Jam mulai sama dengan jam selesai berarti tidak
 * ada jam tenang (konsisten dengan `isWithinQuietHours`).
 */
export function quietHoursEnd(
  now: Date,
  prefs: QuietPrefs,
  isInside: (now: Date, prefs: QuietPrefs) => boolean,
): Date | null {
  if (!prefs.quiet_hours_enabled) return null;
  const end = parseClock(prefs.quiet_end);
  if (!end) return null;
  if (!isInside(now, prefs)) return null;

  const timeZone = isValidTimezone(prefs.timezone) ? prefs.timezone.trim() : DEFAULT_TIMEZONE;

  // Jam selesai berikutnya: hari ini bila belum lewat, besok bila sudah.
  const p = partsInZone(now, timeZone);
  const nowMin = p.hour * 60 + p.minute;
  const endMin = end.hour * 60 + end.minute;
  const dayOffset = nowMin < endMin ? 0 : 1;

  // Susun "jam dinding" selesai di zona penerima, lalu konversi ke UTC.
  const naiveUtc = Date.UTC(p.year, p.month - 1, p.day + dayOffset, end.hour, end.minute);
  const offsetAtTarget = zoneOffsetMinutes(new Date(naiveUtc), timeZone);

  // Satu putaran koreksi cukup untuk zona tanpa DST; untuk zona ber-DST, offset
  // dihitung pada perkiraan waktu target (bukan pada `now`) yang bisa berbeda
  // satu jam tepat di hari pergantian. Ulangi sekali agar hasilnya stabil.
  let result = naiveUtc - offsetAtTarget * 60_000;
  const secondOffset = zoneOffsetMinutes(new Date(result), timeZone);
  if (secondOffset !== offsetAtTarget) result = naiveUtc - secondOffset * 60_000;

  return new Date(result);
}

/** Label untuk kalimat UI, mis. "07.00" atau "besok 07.00". */
export function quietHoursEndLabel(now: Date, end: Date, timeZone?: string): string {
  const zone = isValidTimezone(timeZone) ? timeZone.trim() : DEFAULT_TIMEZONE;
  let time = '';
  try {
    time = new Intl.DateTimeFormat('id-ID', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(end)
      .replace(/:/g, '.');
  } catch {
    time = `${String(end.getUTCHours()).padStart(2, '0')}.${String(end.getUTCMinutes()).padStart(2, '0')}`;
  }
  const here = partsInZone(now, zone);
  const there = partsInZone(end, zone);
  const sameDay = here.year === there.year && here.month === there.month && here.day === there.day;
  return sameDay ? time : `besok ${time}`;
}
