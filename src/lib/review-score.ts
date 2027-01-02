/**
 * Aggregator skor rating & distribusi bintang (1–5).
 */
export function summarizeRatings(ratings: number[]): {
  count: number;
  average: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
} {
  const dist: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let count = 0;
  for (const raw of ratings) {
    const val = Number(raw);
    if (!Number.isFinite(val)) continue;
    const n = Math.round(val);
    if (n >= 1 && n <= 5) {
      const clamped = Math.min(5, Math.max(1, val));
      dist[n as 1 | 2 | 3 | 4 | 5] += 1;
      sum += clamped;
      count += 1;
    }
  }
  return {
    count,
    average: count > 0 ? Number((sum / count).toFixed(2)) : 0,
    distribution: dist,
  };
}
