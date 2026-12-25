export interface BottleneckReport {
  counts: { menunggu: number; dikerjakan: number; revisi: number };
  totalActive: number;
  bottleneckStage: 'menunggu' | 'dikerjakan' | 'revisi' | null;
  revisionRatioPercent: number;
  overloaded: boolean;
}

export function detectProductionBottleneck(statuses: string[], capacityLimit: number = 15): BottleneckReport {
  const counts = { menunggu: 0, dikerjakan: 0, revisi: 0 };
  for (const s of statuses) {
    if (s === 'menunggu') counts.menunggu += 1;
    else if (s === 'dikerjakan') counts.dikerjakan += 1;
    else if (s === 'revisi') counts.revisi += 1;
  }
  const totalActive = counts.menunggu + counts.dikerjakan + counts.revisi;
  const revisionRatioPercent = totalActive > 0 ? Math.round((counts.revisi / totalActive) * 100) : 0;

  let bottleneckStage: BottleneckReport['bottleneckStage'] = null;
  if (totalActive > 0) {
    const entries: Array<['menunggu' | 'dikerjakan' | 'revisi', number]> = [
      ['menunggu', counts.menunggu],
      ['dikerjakan', counts.dikerjakan],
      ['revisi', counts.revisi],
    ];
    entries.sort((a, b) => b[1] - a[1]);
    bottleneckStage = entries[0][0];
  }

  return {
    counts,
    totalActive,
    bottleneckStage,
    revisionRatioPercent,
    overloaded: totalActive >= capacityLimit,
  };
}
