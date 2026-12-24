/**
 * Helper sanitasi daftar nomor broadcast WhatsApp (dedupe + normalisasi + batas batch).
 */
import { normalizeWA } from './format';

export function sanitizeBroadcastList(rawText: string, maxBatch = 50): {
  validNumbers: string[];
  invalidCount: number;
  duplicateCount: number;
  truncatedCount: number;
} {
  const tokens = String(rawText ?? '')
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const allValid: string[] = [];
  let invalidCount = 0;
  let duplicateCount = 0;

  for (const token of tokens) {
    const wa = normalizeWA(token);
    if (!wa || wa.length < 10 || wa.length > 15) {
      invalidCount += 1;
      continue;
    }
    if (seen.has(wa)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(wa);
    allValid.push(wa);
  }

  const limit = Math.max(1, Math.min(200, Math.floor(maxBatch)));
  const validNumbers = allValid.slice(0, limit);
  const truncatedCount = Math.max(0, allValid.length - validNumbers.length);
  return { validNumbers, invalidCount, duplicateCount, truncatedCount };
}
