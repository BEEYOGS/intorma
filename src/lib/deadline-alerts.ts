export type DeadlineUrgency = 'terlambat' | 'kritis' | 'hari_ini' | 'besok' | 'aman';

export function classifyDeadlineUrgency(deadlineIso: string | null | undefined, nowMs: number = Date.now()): {
  urgency: DeadlineUrgency;
  hoursLeft: number | null;
  priorityScore: number;
  label: string;
} {
  if (!deadlineIso) {
    return { urgency: 'aman', hoursLeft: null, priorityScore: 10, label: 'Fleksibel' };
  }
  const target = new Date(deadlineIso).getTime();
  if (Number.isNaN(target)) {
    return { urgency: 'aman', hoursLeft: null, priorityScore: 10, label: 'Fleksibel' };
  }
  const hoursLeft = Number(((target - nowMs) / 3_600_000).toFixed(1));
  if (hoursLeft < 0) return { urgency: 'terlambat', hoursLeft, priorityScore: 100, label: 'Terlambat' };
  if (hoursLeft <= 6) return { urgency: 'kritis', hoursLeft, priorityScore: 90, label: 'Kritis (<6j)' };
  if (hoursLeft <= 24) return { urgency: 'hari_ini', hoursLeft, priorityScore: 70, label: 'Hari ini' };
  if (hoursLeft <= 48) return { urgency: 'besok', hoursLeft, priorityScore: 45, label: 'Besok' };
  return { urgency: 'aman', hoursLeft, priorityScore: 20, label: 'Aman' };
}
