import { tanggal } from './format';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

/** Label waktu relatif yang ringkas untuk percakapan dan aktivitas terbaru. */
export function relativeTimeLabel(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const diff = now - date.getTime();
  if (!Number.isFinite(diff) || diff < 45_000) return 'baru saja';
  if (diff < HOUR_MS) return `${Math.max(1, Math.floor(diff / MINUTE_MS))} mnt lalu`;
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)} jam lalu`;
  if (diff < WEEK_MS) return `${Math.floor(diff / DAY_MS)} hr lalu`;
  return tanggal(iso);
}

export const LIVE_TIME_TICK_MS = 30_000;