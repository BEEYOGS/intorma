/**
 * Kalkulator biaya jasa pasang & transportasi tim lapangan Singkawang.
 */
export function estimateSignageInstall(input: {
  areaM2: number;
  distanceKm: number;
  heightMeters?: number;
  needsScaffolding?: boolean;
}): { installFee: number; transportFee: number; equipmentFee: number; totalFee: number } {
  const area = Math.max(0.5, Number(input.areaM2) || 0.5);
  const km = Math.max(0, Number(input.distanceKm) || 0);
  const height = Math.max(1, Number(input.heightMeters ?? 2));
  const installFee = Math.max(100000, Math.round(area * 45000 * (height > 4 ? 1.4 : 1)));
  const transportFee = Math.round(km * 5000);
  const equipmentFee = input.needsScaffolding ? 150000 : 0;
  return {
    installFee,
    transportFee,
    equipmentFee,
    totalFee: installFee + transportFee + equipmentFee,
  };
}
