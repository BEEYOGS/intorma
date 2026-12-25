const STORAGE_KEY = 'intorma.catalog.search_history';
const MAX_HISTORY = 8;

export function normalizeSearchTerm(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 60);
}

export function readSearchHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function pushSearchHistory(term: string, existing?: string[]): string[] {
  const clean = normalizeSearchTerm(term);
  const current = existing ?? readSearchHistory();
  if (clean.length < 2) return current;
  const deduped = [clean, ...current.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_HISTORY);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(deduped));
    } catch {
      /* abaikan bila kuota penuh */
    }
  }
  return deduped;
}

export function clearSearchHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* abaikan */
  }
}
