/**
 * State filter katalog <-> query string. Dipisah dari komponen agar aturan
 * normalisasi bisa diuji dan URL selalu bisa dibagikan / di-refresh.
 */

export const CATEGORY_VALUES = ['all', 'design', 'print', 'fast', 'favorites', 'other'] as const;
export const BUDGET_VALUES = ['all', 'under100', '100to300', 'over300'] as const;
export const SORT_VALUES = ['recommended', 'cheapest', 'fastest'] as const;

export type CatalogCategory = (typeof CATEGORY_VALUES)[number];
export type CatalogBudget = (typeof BUDGET_VALUES)[number];
export type CatalogSort = (typeof SORT_VALUES)[number];

export type CatalogFilterState = {
  query: string;
  category: CatalogCategory;
  budget: CatalogBudget;
  sort: CatalogSort;
};

export const DEFAULT_CATALOG_FILTERS: CatalogFilterState = {
  query: '',
  category: 'all',
  budget: 'all',
  sort: 'recommended',
};

const QUERY_MAX = 60;

function pick<T extends string>(values: readonly T[], raw: string | null, fallback: T): T {
  return values.includes(raw as T) ? (raw as T) : fallback;
}

/** Baca filter dari query string dengan nilai default untuk parameter asing. */
export function parseCatalogSearch(search: string): CatalogFilterState {
  const params = new URLSearchParams(search);
  const query = (params.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, QUERY_MAX);
  return {
    query,
    category: pick(CATEGORY_VALUES, params.get('kategori'), 'all'),
    budget: pick(BUDGET_VALUES, params.get('anggaran'), 'all'),
    sort: pick(SORT_VALUES, params.get('urutkan'), 'recommended'),
  };
}

export type CatalogFilterAction =
  | { type: 'patch'; patch: Partial<CatalogFilterState> }
  | { type: 'sync'; search: string }
  | { type: 'reset' };

function sameFilters(a: CatalogFilterState, b: CatalogFilterState): boolean {
  return (
    a.query === b.query && a.category === b.category && a.budget === b.budget && a.sort === b.sort
  );
}

/** Reducer tunggal: perubahan manual pengguna dan tarikan dari URL memakai jalur sama. */
export function catalogFilterReducer(
  state: CatalogFilterState,
  action: CatalogFilterAction,
): CatalogFilterState {
  switch (action.type) {
    case 'patch': {
      const next = { ...state, ...action.patch };
      return sameFilters(next, state) ? state : next;
    }
    case 'sync': {
      const next = parseCatalogSearch(action.search);
      return sameFilters(next, state) ? state : next;
    }
    case 'reset':
      return sameFilters(state, DEFAULT_CATALOG_FILTERS) ? state : DEFAULT_CATALOG_FILTERS;
    default:
      return state;
  }
}

/**
 * Tulis filter ke query string. Nilai default dihilangkan supaya URL bersih,
 * dan urutan parameter dibuat tetap agar perbandingan string bisa dipakai
 * untuk mencegah riwayat ganda.
 */
export function serializeCatalogSearch(state: CatalogFilterState): string {
  return buildCatalogSearch(state) ? `?${buildCatalogSearch(state)}` : '';
}

/** Versi tanpa '?' untuk dibandingkan langsung dengan window.location.search. */
export function buildCatalogSearch(state: CatalogFilterState): string {
  const params = new URLSearchParams();
  const query = state.query.replace(/\s+/g, ' ').trim().slice(0, QUERY_MAX);
  if (query) params.set('q', query);
  if (state.category !== 'all') params.set('kategori', state.category);
  if (state.budget !== 'all') params.set('anggaran', state.budget);
  if (state.sort !== 'recommended') params.set('urutkan', state.sort);
  return params.toString();
}

export function isDefaultCatalogSearch(state: CatalogFilterState): boolean {
  return serializeCatalogSearch(state) === '';
}

export function activeFilterCount(state: CatalogFilterState): number {
  let n = 0;
  if (state.query.trim()) n += 1;
  if (state.category !== 'all') n += 1;
  if (state.budget !== 'all') n += 1;
  if (state.sort !== 'recommended') n += 1;
  return n;
}

/** Ringkasan untuk live region: '12 dari 14 layanan' + filter aktif. */
export function resultSummary(shown: number, total: number, state: CatalogFilterState): string {
  const base =
    shown === total ? `${total} layanan ditampilkan` : `${shown} dari ${total} layanan ditampilkan`;
  const parts: string[] = [];
  if (state.query.trim()) parts.push(`pencarian "${state.query.trim()}"`);
  if (state.category !== 'all') parts.push(`kategori ${state.category}`);
  if (state.budget !== 'all') parts.push('filter anggaran');
  if (state.sort !== 'recommended') parts.push('urutan diubah');
  return parts.length ? `${base}, ${parts.join(', ')}.` : `${base}.`;
}