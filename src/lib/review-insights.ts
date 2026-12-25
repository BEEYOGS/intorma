export interface ReviewDistribution {
  total: number;
  average: number;
  satisfactionPercent: number;
  counts: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function computeReviewInsights(ratings: number[]): ReviewDistribution {
  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let positive = 0;
  let total = 0;

  for (const raw of ratings) {
    const r = Math.min(5, Math.max(1, Math.round(raw))) as 1 | 2 | 3 | 4 | 5;
    if (!Number.isFinite(r)) continue;
    counts[r] += 1;
    sum += r;
    if (r >= 4) positive += 1;
    total += 1;
  }

  return {
    total,
    average: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    satisfactionPercent: total > 0 ? Math.round((positive / total) * 100) : 0,
    counts,
  };
}
