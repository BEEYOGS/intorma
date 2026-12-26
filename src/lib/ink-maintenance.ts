/**
 * Scheduler perawatan printhead & nozzle check agar mesin tidak buntu.
 */
export function evaluatePrintheadMaintenance(input: {
  hoursSinceLastNozzleCheck: number;
  hoursSinceDeepClean: number;
}): {
  needsNozzleCheck: boolean;
  needsDeepClean: boolean;
  status: 'SEHAT' | 'PERAWATAN' | 'SEGERA_BERSIHKAN';
} {
  const nozzle = Math.max(0, Number(input.hoursSinceLastNozzleCheck) || 0);
  const deep = Math.max(0, Number(input.hoursSinceDeepClean) || 0);
  const needsNozzleCheck = nozzle >= 12;
  const needsDeepClean = deep >= 120;
  const status = needsDeepClean ? 'SEGERA_BERSIHKAN' : needsNozzleCheck ? 'PERAWATAN' : 'SEHAT';
  return { needsNozzleCheck, needsDeepClean, status };
}
