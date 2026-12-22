/**
 * Status lipat/buka grup navigasi (gaya sidebar YouTube).
 *
 * Disimpan sebagai peta `{ [namaGrup]: true }` yang berarti grup sedang
 * DILIPAT. Grup yang tidak ada di peta = terbuka (default), sehingga pengguna
 * baru selalu melihat seluruh menu dan tidak ada halaman yang tersembunyi
 * tanpa disadari.
 */
export type CollapsedGroups = Record<string, boolean>;

/** Baca JSON localStorage dengan aman; hanya grup yang dikenal yang diakui. */
export function parseCollapsedGroups(
  raw: string | null,
  groups: readonly string[],
): CollapsedGroups {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const result: CollapsedGroups = {};
    for (const group of groups) {
      if (record[group] === true) result[group] = true;
    }
    return result;
  } catch {
    return {};
  }
}

/** Balik status satu grup tanpa mengubah objek lama. */
export function toggleCollapsedGroup(current: CollapsedGroups, group: string): CollapsedGroups {
  const next: CollapsedGroups = { ...current };
  if (next[group]) delete next[group];
  else next[group] = true;
  return next;
}

/**
 * Pastikan grup yang memuat halaman aktif terbuka. Mengembalikan objek yang
 * SAMA bila grup sudah terbuka supaya React tidak memicu render tambahan.
 */
export function withGroupExpanded(current: CollapsedGroups, group: string): CollapsedGroups {
  if (!current[group]) return current;
  const next: CollapsedGroups = { ...current };
  delete next[group];
  return next;
}

export function isGroupCollapsed(current: CollapsedGroups, group: string): boolean {
  return current[group] === true;
}

export function readCollapsedGroups(storageKey: string, groups: readonly string[]): CollapsedGroups {
  try {
    if (typeof window === 'undefined') return {};
    return parseCollapsedGroups(window.localStorage.getItem(storageKey), groups);
  } catch {
    return {};
  }
}

export function writeCollapsedGroups(storageKey: string, state: CollapsedGroups): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* localStorage bisa diblokir (mode privat); status lipat cukup hidup di memori. */
  }
}
