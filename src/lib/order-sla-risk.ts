export function assessOrderSlaRisk(input: {
  hoursLeft: number;
  remainingTasks: number;
  hoursPerTask?: number;
}): { risk: 'rendah' | 'sedang' | 'tinggi'; bufferHours: number } {
  const perTask = Math.max(0.25, input.hoursPerTask ?? 2);
  const required = Math.max(0, input.remainingTasks) * perTask;
  const bufferHours = Number((input.hoursLeft - required).toFixed(1));
  const risk = bufferHours < 0 ? 'tinggi' : bufferHours < 4 ? 'sedang' : 'rendah';
  return { risk, bufferHours };
}
