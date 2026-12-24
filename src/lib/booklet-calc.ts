/**
 * Kalkulator cetak buku / katalog / majalah (kelipatan halaman, tebal punggung/spine, & berat).
 */
export type BindingType = 'saddle_stitch' | 'perfect_bind' | 'spiral';

const PAPER_CALIPER_MM: Record<number, number> = {
  70: 0.09,
  80: 0.1,
  100: 0.11,
  120: 0.12,
  150: 0.14,
  210: 0.21,
  260: 0.26,
};

export interface BookletCalcInput {
  pages: number;
  qty: number;
  paperGsm: number;
  coverGsm?: number;
  binding: BindingType;
  widthCm?: number;
  heightCm?: number;
}

export interface BookletCalcResult {
  normalizedPages: number;
  blankPagesAdded: number;
  sheetsPerBook: number;
  totalSheets: number;
  spineWidthMm: number;
  weightGramsPerBook: number;
  totalWeightKg: number;
}

export function calculateBooklet(input: BookletCalcInput): BookletCalcResult {
  const rawPages = Math.max(4, Math.floor(input.pages || 4));
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const w = Math.max(10, Number(input.widthCm ?? 14.8)); // default A5
  const h = Math.max(10, Number(input.heightCm ?? 21));
  const innerGsm = Math.max(60, Number(input.paperGsm) || 80);
  const coverGsm = Math.max(120, Number(input.coverGsm ?? 260));

  const normalizedPages =
    input.binding === 'saddle_stitch' ? Math.ceil(rawPages / 4) * 4 : Math.ceil(rawPages / 2) * 2;
  const blankPagesAdded = normalizedPages - rawPages;
  const sheetsPerBook = normalizedPages / 2; // 2 halaman per lembar bolak-balik
  const totalSheets = sheetsPerBook * qty;

  const caliper = PAPER_CALIPER_MM[innerGsm] ?? innerGsm * 0.0011;
  const coverCaliper = PAPER_CALIPER_MM[coverGsm] ?? coverGsm * 0.001;
  const spineWidthMm =
    input.binding === 'perfect_bind'
      ? Number((sheetsPerBook * caliper + coverCaliper * 2 + 0.5).toFixed(1))
      : Number((sheetsPerBook * caliper).toFixed(1));

  const pageAreaM2 = (w / 100) * (h / 100);
  const innerWeight = pageAreaM2 * innerGsm * sheetsPerBook;
  const coverWeight = pageAreaM2 * coverGsm * 2;
  const weightGramsPerBook = Math.round(innerWeight + coverWeight);

  return {
    normalizedPages,
    blankPagesAdded,
    sheetsPerBook,
    totalSheets,
    spineWidthMm,
    weightGramsPerBook,
    totalWeightKg: Number(((weightGramsPerBook * qty) / 1000).toFixed(2)),
  };
}
