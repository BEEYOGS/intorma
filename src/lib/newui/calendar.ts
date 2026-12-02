export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isDisabled: boolean;
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const WEEKDAYS_FULL_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const WEEKDAYS_SHORT_MON_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

export function getMonthNamesId(): readonly string[] {
  return MONTHS_ID;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function addDaysIso(days: number, fromDate: Date = new Date()): string {
  const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  d.setDate(d.getDate() + days);
  return toIsoLocal(d);
}

export function formatIndonesianDate(iso: string): string {
  const parsed = parseIsoParts(iso);
  if (!parsed) return iso;
  const d = new Date(parsed.year, parsed.month, parsed.day);
  const weekday = WEEKDAYS_FULL_ID[d.getDay()];
  const month = MONTHS_SHORT_ID[parsed.month];
  return `${weekday}, ${parsed.day} ${month} ${parsed.year}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/**
 * Generates a dynamic Monday-first grid (35 cells for 5 weeks or 42 cells for 6 weeks).
 */
export function buildCalendarGrid(
  viewYear: number,
  viewMonth: number,
  options: { minIso?: string; maxIso?: string; todayIso?: string } = {},
): CalendarCell[] {
  const todayIso = options.todayIso ?? toIsoLocal(new Date());
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6 offset
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);

  const lastDayOfMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const lastDateOfViewMonth = new Date(viewYear, viewMonth, lastDayOfMonth);
  const test35End = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + 34);
  const totalCells = lastDateOfViewMonth > test35End ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const iso = toIsoLocal(cur);
    const inMonth = cur.getFullYear() === viewYear && cur.getMonth() === viewMonth;
    const beforeMin = Boolean(options.minIso && iso < options.minIso);
    const afterMax = Boolean(options.maxIso && iso > options.maxIso);

    cells.push({
      iso,
      day: cur.getDate(),
      inMonth,
      isToday: iso === todayIso,
      isDisabled: beforeMin || afterMax,
    });
  }
  return cells;
}
