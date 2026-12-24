/**
 * Kalkulator biaya penyusutan & listrik mesin cetak per jam.
 */
export function estimateMachineCostPerHour(input: {
  purchasePrice: number;
  lifespanHours: number;
  watts: number;
  kwhTariff?: number;
  maintenanceMonthly?: number;
  hoursPerMonth?: number;
}): {
  depreciationPerHour: number;
  electricityPerHour: number;
  maintenancePerHour: number;
  totalPerHour: number;
} {
  const life = Math.max(100, Number(input.lifespanHours) || 5000);
  const tariff = Math.max(500, Number(input.kwhTariff ?? 1699));
  const hrsMonth = Math.max(10, Number(input.hoursPerMonth ?? 180));

  const depreciationPerHour = Math.round(Math.max(0, input.purchasePrice) / life);
  const electricityPerHour = Math.round((Math.max(0, input.watts) / 1000) * tariff);
  const maintenancePerHour = Math.round(Math.max(0, input.maintenanceMonthly ?? 0) / hrsMonth);
  return {
    depreciationPerHour,
    electricityPerHour,
    maintenancePerHour,
    totalPerHour: depreciationPerHour + electricityPerHour + maintenancePerHour,
  };
}
