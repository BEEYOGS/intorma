/**
 * Kalkulator Branding Mobil & Decal Motor.
 */
export type VehicleType = 'motor' | 'hatchback' | 'mpv_suv' | 'pickup_box';
export type WrapCoverage = 'partial' | 'half' | 'full';

const VEHICLE_AREA: Record<VehicleType, number> = {
  motor: 2.2,
  hatchback: 12,
  mpv_suv: 16,
  pickup_box: 22,
};

const COVERAGE_MULT: Record<WrapCoverage, number> = {
  partial: 0.35,
  half: 0.6,
  full: 1.0,
};

export function estimateCarWrap(input: {
  vehicle: VehicleType;
  coverage: WrapCoverage;
  withLamination?: boolean;
}): { areaM2: number; materialCost: number; installCost: number; totalPrice: number } {
  const areaM2 = Number((VEHICLE_AREA[input.vehicle] * COVERAGE_MULT[input.coverage]).toFixed(1));
  const rate = input.withLamination === false ? 145000 : 195000;
  const materialCost = Math.round(areaM2 * rate);
  const installCost = Math.round(areaM2 * 95000);
  return { areaM2, materialCost, installCost, totalPrice: materialCost + installCost };
}
