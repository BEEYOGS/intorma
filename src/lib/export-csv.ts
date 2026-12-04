/**
 * Helper ekspor CSV tanpa dependency tambahan.
 *
 * Semua sel teks selalu dikutip agar nomor WhatsApp yang berawalan "0" dan
 * karakter non-ASCII tetap utuh saat dibuka di Excel/Google Sheets.
 */

export type CsvCell = string | number | boolean | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvCell;
}

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  return '"' + String(value).replace(/"/g, '""') + '"';
}

/** Bangun isi CSV (header + baris) dengan CRLF agar ramah Excel. */
export function buildCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const header = columns.map((column) => escapeCell(column.header)).join(',');
  const body = rows.map((row) =>
    columns.map((column) => escapeCell(column.value(row))).join(','),
  );
  return [header, ...body].join('\r\n');
}

/** Unduh CSV di browser; BOM UTF-8 menjaga karakter seperti "·" dan "—". */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Stamp tanggal lokal untuk nama file: 2026-12-04. */
export function csvDateStamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Kunci tanggal lokal (YYYY-MM-DD) dari ISO string/Date, null jika tidak valid. */
export function localDateKey(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Filter item berdasarkan rentang tanggal lokal inklusif.
 * Nilai kosong berarti batas tersebut tidak dibatasi.
 */
export function filterByDateRange<T>(
  items: readonly T[],
  from: string,
  to: string,
  getDate: (item: T) => string | Date,
): T[] {
  if (!from && !to) return [...items];
  return items.filter((item) => {
    const key = localDateKey(getDate(item));
    if (!key) return false;
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  });
}
