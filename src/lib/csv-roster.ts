/**
 * Utilitas murni untuk parsing roster CSV (Jersey / ID Card / Stiker)
 * dan ekspor CSV pesanan siap buka di Excel (RFC-4180 + BOM UTF-8).
 */
import type { Order } from './types';

export interface ParsedRosterRow {
  name: string;
  number: string;
  size: string;
}

function splitCsvLine(line: string, sep: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseRosterCsv(raw: string): ParsedRosterRow[] {
  const cleaned = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const firstCols = splitCsvLine(lines[0], sep).map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) => /nama|name|napung|nomor|no|nopung|size|ukuran/.test(c));

  const nameIdx = hasHeader ? firstCols.findIndex((c) => /nama|name|napung/.test(c)) : 0;
  const numIdx = hasHeader ? firstCols.findIndex((c) => /nomor|no|nopung|number/.test(c)) : 1;
  const sizeIdx = hasHeader ? firstCols.findIndex((c) => /size|ukuran/.test(c)) : 2;

  const dataLines = hasHeader ? lines.slice(1) : lines;
  return dataLines
    .map((line) => {
      const cols = splitCsvLine(line, sep);
      return {
        name: (cols[nameIdx >= 0 ? nameIdx : 0] ?? '').trim(),
        number: (cols[numIdx >= 0 ? numIdx : 1] ?? '').trim(),
        size: (cols[sizeIdx >= 0 ? sizeIdx : 2] ?? 'L').trim().toUpperCase() || 'L',
      };
    })
    .filter((row) => row.name.length > 0 || row.number.length > 0);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ordersToCsv(orders: readonly Order[]): string {
  const headers = [
    'Kode',
    'Tanggal',
    'Pelanggan',
    'WhatsApp',
    'Layanan',
    'Qty',
    'Status',
    'Bayar',
    'Harga',
    'Desainer',
    'Tahap SPK',
  ];
  const rows = orders.map((o) =>
    [
      o.code,
      o.created_at,
      o.name,
      o.wa,
      o.service_label || o.service_name,
      o.qty ?? 1,
      o.status,
      o.paid ? 'LUNAS' : 'BELUM',
      o.price ?? '',
      o.workflow?.designer ?? '',
      o.workflow?.design_stage ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}
