/**
 * Generator batch roster Jersey (`plugjrsy` ready) dengan catatan
 * toleransi susut press sublimasi ±2 cm.
 *
 * Semua fungsi murni agar bisa dipakai browser, ekspor CSV, dan pengujian unit.
 */

export const JERSEY_PRESS_SHRINKAGE_CM = 2;

export interface JerseySizeSpec {
  code: string;
  label: string;
  widthCm: number;
  lengthCm: number;
}

export const JERSEY_SIZE_CHART: readonly JerseySizeSpec[] = [
  { code: 'K-S', label: 'Anak S', widthCm: 36, lengthCm: 48 },
  { code: 'K-M', label: 'Anak M', widthCm: 39, lengthCm: 52 },
  { code: 'K-L', label: 'Anak L', widthCm: 42, lengthCm: 56 },
  { code: 'K-XL', label: 'Anak XL', widthCm: 45, lengthCm: 60 },
  { code: 'XS', label: 'XS', widthCm: 46, lengthCm: 66 },
  { code: 'S', label: 'S', widthCm: 48, lengthCm: 68 },
  { code: 'M', label: 'M', widthCm: 50, lengthCm: 70 },
  { code: 'L', label: 'L', widthCm: 52, lengthCm: 72 },
  { code: 'XL', label: 'XL', widthCm: 54, lengthCm: 74 },
  { code: 'XXL', label: 'XXL', widthCm: 57, lengthCm: 76 },
  { code: '3XL', label: '3XL', widthCm: 60, lengthCm: 78 },
  { code: '4XL', label: '4XL', widthCm: 63, lengthCm: 80 },
  { code: '5XL', label: '5XL', widthCm: 66, lengthCm: 82 },
];

export interface JerseyBatchRow {
  id: string;
  name: string;
  number: string;
  size: string;
  notes: string;
}

export interface JerseyEvaluatedRow extends JerseyBatchRow {
  normalizedSize: string;
  baseSizeLabel: string;
  adjustedPressSize: string;
  warnings: string[];
}

export function normalizeJerseySize(raw: string): string {
  const clean = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (clean === '2XL') return 'XXL';
  if (clean === 'XXXL') return '3XL';
  if (clean === 'XXXXL') return '4XL';
  if (clean === 'KS' || clean === 'ANAKS') return 'K-S';
  if (clean === 'KM' || clean === 'ANAKM') return 'K-M';
  if (clean === 'KL' || clean === 'ANAKL') return 'K-L';
  if (clean === 'KXL' || clean === 'ANAKXL') return 'K-XL';
  return clean || 'L';
}

export function computeAdjustedPressSize(rawSize: string, shrinkageCm = JERSEY_PRESS_SHRINKAGE_CM): {
  normalizedSize: string;
  baseSizeLabel: string;
  adjustedPressSize: string;
  known: boolean;
} {
  const normalizedSize = normalizeJerseySize(rawSize);
  const spec = JERSEY_SIZE_CHART.find((s) => s.code === normalizedSize);
  if (!spec) {
    return {
      normalizedSize,
      baseSizeLabel: 'Ukuran khusus',
      adjustedPressSize: `Pola custom (+${shrinkageCm} cm susut press, toleransi ±${shrinkageCm} cm)`,
      known: false,
    };
  }
  return {
    normalizedSize,
    baseSizeLabel: `${spec.widthCm}×${spec.lengthCm} cm`,
    adjustedPressSize: `${spec.widthCm + shrinkageCm}×${spec.lengthCm + shrinkageCm} cm (toleransi susut press ±${shrinkageCm} cm)`,
    known: true,
  };
}

export function evaluateJerseyBatch(rows: readonly JerseyBatchRow[]): JerseyEvaluatedRow[] {
  const numberCounts = new Map<string, number>();
  for (const row of rows) {
    const num = row.number.trim();
    if (!num) continue;
    numberCounts.set(num, (numberCounts.get(num) ?? 0) + 1);
  }

  return rows.map((row) => {
    const warnings: string[] = [];
    const name = row.name.trim();
    const num = row.number.trim();
    const sizeInfo = computeAdjustedPressSize(row.size);

    if (!name) warnings.push('Nama punggung kosong');
    if (num && (numberCounts.get(num) ?? 0) > 1) warnings.push(`Nomor punggung #${num} duplikat`);
    if (!sizeInfo.known) warnings.push(`Ukuran "${row.size}" di luar tabel standar`);

    return {
      ...row,
      normalizedSize: sizeInfo.normalizedSize,
      baseSizeLabel: sizeInfo.baseSizeLabel,
      adjustedPressSize: sizeInfo.adjustedPressSize,
      warnings,
    };
  });
}

export function summarizeJerseySizes(rows: readonly JerseyBatchRow[]): Array<{ size: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = normalizeJerseySize(row.size);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([size, count]) => ({ size, count }))
    .sort((a, b) => a.size.localeCompare(b.size));
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '');
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

export function jerseyBatchToCsv(rows: readonly JerseyBatchRow[]): string {
  const evaluated = evaluateJerseyBatch(rows);
  const header = ['No', 'Napung', 'Nopung', 'Ukuran', 'Ukuran Jadi', 'Ukuran Press (+2cm)', 'Catatan'];
  const lines = evaluated.map((row, idx) =>
    [
      String(idx + 1),
      row.name.trim(),
      row.number.trim(),
      row.normalizedSize,
      row.baseSizeLabel,
      row.adjustedPressSize,
      row.notes.trim(),
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[header.join(','), ...lines].join('\r\n')}`;
}

export function buildJerseyOrderSummary(rows: readonly JerseyBatchRow[], teamName = ''): string {
  const sizes = summarizeJerseySizes(rows)
    .map((entry) => `${entry.size}:${entry.count}`)
    .join(', ');
  const header = [
    `BATCH JERSEY (plugjrsy ready)${teamName.trim() ? ` — ${teamName.trim()}` : ''}`,
    `Total pcs: ${rows.length} | Rekap ukuran: ${sizes || '-'}`,
    `Catatan produksi: Toleransi susut press sublimasi ±${JERSEY_PRESS_SHRINKAGE_CM} cm.`,
    '',
  ];
  const lines = evaluateJerseyBatch(rows).map(
    (row, idx) =>
      `${idx + 1}. ${row.name.trim() || '(tanpa nama)'} | #${row.number.trim() || '-'} | ${row.normalizedSize} | Press: ${row.adjustedPressSize}${row.notes.trim() ? ` | ${row.notes.trim()}` : ''}`,
  );
  return [...header, ...lines].join('\n');
}

export function mapTableToJerseyRows(table: readonly (readonly unknown[])[]): JerseyBatchRow[] {
  if (table.length === 0) return [];
  const header = table[0].map((cell) => String(cell ?? '').trim().toLowerCase());
  const looksLikeHeader = header.some((cell) => /nama|napung|nomor|nopung|size|ukuran|note|catatan/.test(cell));

  const findCol = (pattern: RegExp, fallback: number): number => {
    const idx = header.findIndex((cell) => pattern.test(cell));
    return idx >= 0 ? idx : fallback;
  };

  const nameCol = looksLikeHeader ? findCol(/napung|nama|name|player|pemain/, 0) : 0;
  const numCol = looksLikeHeader ? findCol(/nopung|nomor|number|no\b|#/, 1) : 1;
  const sizeCol = looksLikeHeader ? findCol(/ukuran|size/, 2) : 2;
  const noteCol = looksLikeHeader ? findCol(/catatan|note|ket/, 3) : 3;

  const dataRows = looksLikeHeader ? table.slice(1) : table;
  return dataRows
    .map((cells, idx) => ({
      id: `jrs-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
      name: String(cells[nameCol] ?? '').trim(),
      number: String(cells[numCol] ?? '').trim(),
      size: normalizeJerseySize(String(cells[sizeCol] ?? 'L')),
      notes: String(cells[noteCol] ?? '').trim(),
    }))
    .filter((row) => row.name || row.number);
}
