export interface SlaInput { dueAt: string | null; now?: Date; warnHours?: number; }
export function sisaJam(input: SlaInput): number | null {
  if (!input.dueAt) return null;
  const now = input.now ?? new Date();
  return (Date.parse(input.dueAt) - now.getTime()) / 3600000;
}
export type StatusSla = 'ok' | 'warning' | 'breach';
export function statusSla(input: SlaInput): StatusSla {
  const sisa = sisaJam(input);
  if (sisa === null) return 'ok';
  if (sisa < 0) return 'breach';
  const warn = input.warnHours ?? 24;
  if (sisa <= warn) return 'warning';
  return 'ok';
}
