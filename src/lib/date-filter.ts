/**
 * Filter tanggal cepat untuk histori pesanan (spesifikasi internal §7.1).
 * Admin mengetik `051226` untuk 5 Desember 2026, atau memilih preset.
 * Semua tanggal memakai zona waktu lokal perangkat, sama seperti tampilan.
 */

export type DatePreset = 'hari-ini' | 'kemarin' | 'minggu-ini' | 'bulan-ini' | 'tahun-lalu';

export const DATE_PRESETS: ReadonlyArray<{ value: DatePreset; label: string }> = [
  { value: 'hari-ini', label: 'Hari ini' },
  { value: 'kemarin', label: 'Kemarin' },
  { value: 'minggu-ini', label: 'Minggu ini' },
  { value: 'bulan-ini', label: 'Bulan ini' },
  { value: 'tahun-lalu', label: 'Tahun lalu' },
];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function isoDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function validDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return isoDateKey(date);
}

/**
 * Terima `ddmmyy`, `ddmmyyyy`, `dd-mm-yy`, `dd/mm/yyyy`, `dd.mm.yyyy`,
 * atau `yyyy-mm-dd`. Mengembalikan kunci ISO `yyyy-mm-dd` atau null.
 */
export function parseQuickDate(input: string, today: Date = new Date()): string | null {
  const raw = input.trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  // Bentuk berpemisah: 5/12/26, 05-12-2026, 5.12.26.
  const separated = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (separated) {
    const year = separated[3].length === 2 ? 2000 + Number(separated[3]) : Number(separated[3]);
    return validDate(year, Number(separated[2]), Number(separated[1]));
  }

  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length === 6) {
    const day = Number(digits.slice(0, 2));
    const month = Number(digits.slice(2, 4));
    const year = 2000 + Number(digits.slice(4, 6));
    return validDate(year, month, day);
  }
  if (digits.length === 8) {
    const day = Number(digits.slice(0, 2));
    const month = Number(digits.slice(2, 4));
    const year = Number(digits.slice(4, 8));
    return validDate(year, month, day);
  }
  if (digits.length === 4) {
    // `ddmm` dianggap tahun berjalan; berguna untuk tanggal dekat.
    return validDate(today.getFullYear(), Number(digits.slice(2, 4)), Number(digits.slice(0, 2)));
  }
  return null;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Rentang tanggal inklusif untuk preset cepat. */
export function presetRange(preset: DatePreset, today: Date = new Date()): { from: string; to: string } {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (preset === 'hari-ini') {
    const key = isoDateKey(base);
    return { from: key, to: key };
  }
  if (preset === 'kemarin') {
    const key = isoDateKey(addDays(base, -1));
    return { from: key, to: key };
  }
  if (preset === 'minggu-ini') {
    // Senin sebagai awal minggu (kebiasaan kerja studio).
    const offset = (base.getDay() + 6) % 7;
    return { from: isoDateKey(addDays(base, -offset)), to: isoDateKey(base) };
  }
  if (preset === 'bulan-ini') {
    return {
      from: isoDateKey(new Date(base.getFullYear(), base.getMonth(), 1)),
      to: isoDateKey(base),
    };
  }
  return {
    from: isoDateKey(new Date(base.getFullYear() - 1, 0, 1)),
    to: isoDateKey(new Date(base.getFullYear() - 1, 11, 31)),
  };
}

/** Label ringkas rentang aktif untuk ditampilkan di toolbar. */
export function rangeLabel(from: string, to: string): string {
  if (!from && !to) return '';
  const format = (key: string) => {
    const [year, month, day] = key.split('-');
    return `${day}/${month}/${year.slice(2)}`;
  };
  if (from && to && from === to) return format(from);
  if (from && to) return `${format(from)} – ${format(to)}`;
  return from ? `sejak ${format(from)}` : `s/d ${format(to)}`;
}
