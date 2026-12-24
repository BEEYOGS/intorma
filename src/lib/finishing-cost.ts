/**
 * Kalkulator biaya finishing tambahan (mata ayam, laminasi, cutting, rounded).
 */
export interface FinishingSelection {
  mataAyam?: boolean;
  laminasi?: boolean;
  kissCut?: boolean;
  dieCut?: boolean;
  roundedCorner?: boolean;
}

export function estimateFinishingCost(input: {
  widthCm: number;
  heightCm: number;
  qty: number;
  options: FinishingSelection;
}): { total: number; breakdown: Array<{ label: string; amount: number }> } {
  const qty = Math.max(1, Math.floor(input.qty || 1));
  const areaM2 = (Math.max(0, input.widthCm) / 100) * (Math.max(0, input.heightCm) / 100);
  const perimeterM = (2 * (Math.max(0, input.widthCm) + Math.max(0, input.heightCm))) / 100;
  const breakdown: Array<{ label: string; amount: number }> = [];

  if (input.options.mataAyam) {
    const holes = Math.max(4, Math.ceil(perimeterM / 0.8));
    breakdown.push({ label: `Mata ayam (${holes} ttk/pcs)`, amount: holes * 1000 * qty });
  }
  if (input.options.laminasi) {
    breakdown.push({ label: 'Laminasi Glossy/Doff', amount: Math.round(areaM2 * 12000 * qty) });
  }
  if (input.options.kissCut) {
    breakdown.push({ label: 'Kiss Cut', amount: 3000 * qty });
  }
  if (input.options.dieCut) {
    breakdown.push({ label: 'Die Cut', amount: 5000 * qty });
  }
  if (input.options.roundedCorner) {
    breakdown.push({ label: 'Rounded Corner', amount: 2500 * qty });
  }

  return {
    total: breakdown.reduce((s, b) => s + b.amount, 0),
    breakdown,
  };
}
