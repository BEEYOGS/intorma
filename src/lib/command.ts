/**
 * Pencarian perintah konsol admin (command palette).
 * Pencocokan subsequence sederhana: makin rapat dan makin banyak awal kata
 * yang cocok, makin tinggi skornya. Tanpa dependensi agar mudah diuji.
 */

export interface CommandEntry {
  id: string;
  label: string;
  group: string;
  hint?: string;
  /** Kata kunci tambahan (sinonim Indonesia/Inggris). */
  keywords?: string[];
  href?: string;
  /** Aksi non-navigasi, ditangani pemanggil. */
  action?: string;
}

const normalise = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

function subsequenceScore(needle: string, haystack: string): number {
  let cursor = 0;
  let streak = 0;
  let score = 0;

  for (const char of needle) {
    let found = -1;
    for (let i = cursor; i < haystack.length; i += 1) {
      if (haystack[i] === char) {
        found = i;
        break;
      }
    }
    if (found === -1) return 0;

    const boundary = found === 0 || /[\s\-/._]/.test(haystack[found - 1]);
    const contiguous = found === cursor;
    streak = contiguous ? streak + 1 : 0;
    score += 1 + (boundary ? 3 : 0) + Math.min(streak, 3);
    cursor = found + 1;
  }

  return score;
}

/** Skor 0 berarti tidak cocok. Label lebih berbobot daripada kata kunci. */
export function scoreCommand(entry: CommandEntry, query: string): number {
  const needle = normalise(query.trim());
  if (!needle) return 1;

  const label = normalise(entry.label);
  const keywords = normalise((entry.keywords ?? []).join(' '));
  const group = normalise(entry.group);

  const labelScore = subsequenceScore(needle, label);
  const keywordScore = subsequenceScore(needle, keywords);
  const groupScore = subsequenceScore(needle, group);

  return Math.max(labelScore * 2, keywordScore, groupScore * 0.5, 0);
}

/** Urutkan entri yang cocok; urutan awal dipakai saat skor sama. */
export function filterCommands(
  entries: readonly CommandEntry[],
  query: string,
  limit = 8,
): CommandEntry[] {
  const safeLimit = Math.max(1, Math.floor(limit));
  if (!query.trim()) return entries.slice(0, safeLimit);

  return entries
    .map((entry, index) => ({ entry, index, score: scoreCommand(entry, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, safeLimit)
    .map((item) => item.entry);
}

/** Indeks berikutnya dengan pembungkusan, aman untuk daftar kosong. */
export function nextCommandIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  const base = Number.isFinite(current) ? Math.trunc(current) : 0;
  return (((base + delta) % length) + length) % length;
}
