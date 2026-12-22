import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isGroupCollapsed,
  parseCollapsedGroups,
  readCollapsedGroups,
  toggleCollapsedGroup,
  withGroupExpanded,
  writeCollapsedGroups,
} from './nav-groups';

const GROUPS = ['Pemilik', 'Produksi'] as const;

test('parseCollapsedGroups: hanya grup dikenal bernilai true yang diakui', () => {
  assert.deepEqual(parseCollapsedGroups(null, GROUPS), {});
  assert.deepEqual(parseCollapsedGroups('bukan-json', GROUPS), {});
  assert.deepEqual(parseCollapsedGroups('[]', GROUPS), {});
  assert.deepEqual(parseCollapsedGroups('"teks"', GROUPS), {});
  assert.deepEqual(parseCollapsedGroups('null', GROUPS), {});

  assert.deepEqual(
    parseCollapsedGroups(
      JSON.stringify({ Pemilik: true, Produksi: false, Lainnya: true, Asing: true }),
      GROUPS,
    ),
    { Pemilik: true },
  );
  assert.deepEqual(
    parseCollapsedGroups(JSON.stringify({ Pemilik: 'true', Produksi: 1 }), GROUPS),
    {},
  );
});

test('toggleCollapsedGroup membalik status tanpa memutasi objek lama', () => {
  const awal = {};
  const dilipat = toggleCollapsedGroup(awal, 'Produksi');
  assert.deepEqual(dilipat, { Produksi: true });
  assert.deepEqual(awal, {}, 'objek lama tidak boleh berubah');

  const dibuka = toggleCollapsedGroup(dilipat, 'Produksi');
  assert.deepEqual(dibuka, {});
  assert.deepEqual(dilipat, { Produksi: true });
  assert.equal(isGroupCollapsed(dibuka, 'Produksi'), false);
  assert.equal(isGroupCollapsed(dilipat, 'Produksi'), true);
});

test('withGroupExpanded membuka grup aktif dan mempertahankan referensi bila sudah terbuka', () => {
  const tertutup = { Produksi: true, Pemilik: true };
  const hasil = withGroupExpanded(tertutup, 'Produksi');
  assert.deepEqual(hasil, { Pemilik: true });
  assert.deepEqual(tertutup, { Produksi: true, Pemilik: true }, 'objek lama tidak boleh berubah');

  const sama = withGroupExpanded(hasil, 'Produksi');
  assert.equal(sama, hasil, 'grup yang sudah terbuka tidak boleh memicu objek baru');
});

test('readCollapsedGroups/writeCollapsedGroups memakai localStorage dengan aman', () => {
  const g = globalThis as { window?: unknown };
  const sebelumnya = g.window;
  const store = new Map<string, string>();
  g.window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    },
  };
  try {
    writeCollapsedGroups('uji-nav', { Produksi: true, Pemilik: true });
    assert.equal(store.get('uji-nav'), JSON.stringify({ Produksi: true, Pemilik: true }));
    assert.deepEqual(readCollapsedGroups('uji-nav', GROUPS), { Produksi: true, Pemilik: true });
    assert.deepEqual(readCollapsedGroups('tidak-ada', GROUPS), {});

    store.set('uji-rusak', '{rusak');
    assert.deepEqual(readCollapsedGroups('uji-rusak', GROUPS), {});

    g.window = {
      localStorage: {
        getItem: () => { throw new Error('diblokir'); },
        setItem: () => { throw new Error('diblokir'); },
      },
    };
    assert.deepEqual(readCollapsedGroups('uji-nav', GROUPS), {});
    assert.doesNotThrow(() => writeCollapsedGroups('uji-nav', { Produksi: true }));
  } finally {
    g.window = sebelumnya;
  }
});
