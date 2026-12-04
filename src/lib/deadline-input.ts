const MS_PER_DAY = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Konversi ISO ke nilai input datetime-local (waktu lokal, tanpa detik). */
export function deadlineInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`;
}

/** Konversi nilai datetime-local ke ISO; kosong berarti tenggat dihapus. */
export function deadlineInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Geser tenggat beberapa hari dari nilai saat ini; tanpa nilai, mulai dari sekarang. */
export function shiftDeadlineInput(value: string, days: number, nowMs = Date.now()): string {
  const base = value ? new Date(value) : new Date(nowMs);
  const from = Number.isNaN(base.getTime()) ? new Date(nowMs) : base;
  return deadlineInputValue(new Date(from.getTime() + days * MS_PER_DAY).toISOString());
}
