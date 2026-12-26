/**
 * Smart Job Batching Engine — mengelompokkan pesanan berdasarkan bahan cetak
 * agar operator tidak sering ganti roll mesin.
 */
export interface BatchableJob {
  code: string;
  media: string;
  areaM2: number;
}

export interface JobBatchGroup {
  media: string;
  jobCount: number;
  totalAreaM2: number;
  codes: string[];
}

export function groupJobsByMedia(jobs: BatchableJob[]): JobBatchGroup[] {
  const map = new Map<string, JobBatchGroup>();
  for (const job of jobs) {
    const key = (job.media || 'Lainnya').trim();
    const existing = map.get(key) ?? { media: key, jobCount: 0, totalAreaM2: 0, codes: [] };
    existing.jobCount += 1;
    existing.totalAreaM2 = Number((existing.totalAreaM2 + Math.max(0, job.areaM2)).toFixed(2));
    existing.codes.push(job.code);
    map.set(key, existing);
  }
  return [...map.values()].sort((a, b) => b.totalAreaM2 - a.totalAreaM2);
}
