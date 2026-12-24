/**
 * Optimasi lebar bahan roll (Flexi / Vinyl / Outdoor) untuk meminimalkan waste.
 */
export const STANDARD_ROLL_WIDTHS_M = [1.0, 1.2, 1.6, 2.2, 3.2] as const;

export interface RollRecommendation {
  rollWidthM: number;
  linearMeters: number;
  usedAreaM2: number;
  billedAreaM2: number;
  wastePercent: number;
}

export function recommendRollMedia(input: {
  widthCm: number;
  heightCm: number;
  qty: number;
  availableWidthsM?: readonly number[];
}): RollRecommendation | null {
  const wM = Math.max(0.01, (Number(input.widthCm) || 0) / 100);
  const hM = Math.max(0.01, (Number(input.heightCm) || 0) / 100);
  const qty = Math.max(1, Math.floor(Number(input.qty) || 1));
  const widths = input.availableWidthsM ?? STANDARD_ROLL_WIDTHS_M;

  const candidates: RollRecommendation[] = [];
  for (const rollWidthM of widths) {
    for (const [across, along] of [
      [wM, hM],
      [hM, wM],
    ]) {
      if (across > rollWidthM) continue;
      const perRow = Math.max(1, Math.floor(rollWidthM / across));
      const rows = Math.ceil(qty / perRow);
      const linearMeters = Number((rows * along).toFixed(2));
      const usedAreaM2 = Number((wM * hM * qty).toFixed(2));
      const billedAreaM2 = Number((rollWidthM * linearMeters).toFixed(2));
      const wastePercent = Number(
        Math.max(0, ((billedAreaM2 - usedAreaM2) / Math.max(0.01, billedAreaM2)) * 100).toFixed(1),
      );
      candidates.push({ rollWidthM, linearMeters, usedAreaM2, billedAreaM2, wastePercent });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.billedAreaM2 - b.billedAreaM2 || a.wastePercent - b.wastePercent);
  return candidates[0];
}
