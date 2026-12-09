import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeFilterCount,
  catalogFilterReducer,
  DEFAULT_CATALOG_FILTERS,
  isDefaultCatalogSearch,
  parseCatalogSearch,
  resultSummary,
  serializeCatalogSearch,
} from './catalog-filters';

test('parseCatalogSearch falls back to defaults for unknown values', () => {
  assert.deepEqual(parseCatalogSearch(''), DEFAULT_CATALOG_FILTERS);
  assert.deepEqual(parseCatalogSearch('?kategori=xyz&anggaran=abc&urutkan=murah'), DEFAULT_CATALOG_FILTERS);
  assert.deepEqual(parseCatalogSearch('?kategori=print'), {
    ...DEFAULT_CATALOG_FILTERS,
    category: 'print',
  });
});

test('parseCatalogSearch normalises array params and query whitespace', () => {
  assert.equal(parseCatalogSearch('?kategori=print&kategori=design').category, 'print');
  assert.equal(parseCatalogSearch('?q=%20%20logo%20%20kartu%20').query, 'logo kartu');
  const long = 'a'.repeat(200);
  assert.equal(parseCatalogSearch(`?q=${long}`).query.length, 60);
});

test('serializeCatalogSearch drops defaults and keeps a stable order', () => {
  assert.equal(serializeCatalogSearch(DEFAULT_CATALOG_FILTERS), '');
  const state = { query: 'logo', category: 'design' as const, budget: 'under100' as const, sort: 'cheapest' as const };
  assert.equal(serializeCatalogSearch(state), '?q=logo&kategori=design&anggaran=under100&urutkan=cheapest');
});

test('parse and serialize round-trip', () => {
  const state = { query: 'kaos', category: 'fast' as const, budget: 'over300' as const, sort: 'fastest' as const };
  assert.deepEqual(parseCatalogSearch(serializeCatalogSearch(state)), state);
});

test('isDefaultCatalogSearch only true when everything is default', () => {
  assert.equal(isDefaultCatalogSearch(DEFAULT_CATALOG_FILTERS), true);
  assert.equal(isDefaultCatalogSearch({ ...DEFAULT_CATALOG_FILTERS, query: 'logo' }), false);
});

test('activeFilterCount counts non-default facets', () => {
  assert.equal(activeFilterCount(DEFAULT_CATALOG_FILTERS), 0);
  assert.equal(
    activeFilterCount({ query: 'logo', category: 'print', budget: 'all', sort: 'fastest' }),
    3,
  );
});

test('resultSummary explains the current result set', () => {
  assert.equal(resultSummary(12, 12, DEFAULT_CATALOG_FILTERS), '12 layanan ditampilkan.');
  assert.equal(
    resultSummary(3, 12, { ...DEFAULT_CATALOG_FILTERS, query: 'logo' }),
    '3 dari 12 layanan ditampilkan, pencarian "logo".',
  );
  assert.equal(
    resultSummary(0, 12, { ...DEFAULT_CATALOG_FILTERS, category: 'favorites' }),
    '0 dari 12 layanan ditampilkan, kategori favorites.',
  );
});
test('catalogFilterReducer patches, resets, and ignores no-op actions', () => {
  const start = DEFAULT_CATALOG_FILTERS;
  const patched = catalogFilterReducer(start, { type: 'patch', patch: { query: 'logo' } });
  assert.equal(patched.query, 'logo');
  assert.equal(catalogFilterReducer(patched, { type: 'patch', patch: { query: 'logo' } }), patched);
  assert.equal(catalogFilterReducer(patched, { type: 'reset' }).query, '');
  assert.equal(catalogFilterReducer(start, { type: 'reset' }), start);
});

test('catalogFilterReducer syncs from a URL string', () => {
  const next = catalogFilterReducer(DEFAULT_CATALOG_FILTERS, {
    type: 'sync',
    search: '?q=kaos&kategori=fast',
  });
  assert.deepEqual(next, { query: 'kaos', category: 'fast', budget: 'all', sort: 'recommended' });
  assert.equal(
    catalogFilterReducer(next, { type: 'sync', search: '?q=kaos&kategori=fast' }),
    next,
  );
});

