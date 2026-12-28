import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { storeRepo, setStoreSqlForTests, getPgSql, type PgCompatSql } from './store';

after(() => {
  setStoreSqlForTests(null);
});

test('checkHealth hanya menjalankan select 1 (tanpa DDL ensureNeonSchema)', async () => {
  const queries: string[] = [];
  const fakeSql: PgCompatSql = {
    async query(text: string) {
      queries.push(text.trim().toLowerCase());
      return [{ '?column?': 1 }];
    },
    async transaction(work) {
      return work(fakeSql);
    },
  };
  setStoreSqlForTests(fakeSql);
  const res = await storeRepo.checkHealth();
  assert.equal(res.ok, true);
  assert.equal(res.driver, 'postgres');
  assert.deepEqual(queries, ['select 1']);
});

test('getPgSql menggunakan kembali instance pool bersama untuk DATABASE_URL yang sama', () => {
  const prev = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://user:pass@127.0.0.1:5432/intorma_pool_test';
  try {
    const a = getPgSql();
    const b = getPgSql();
    assert.ok(a);
    assert.equal(a, b);
  } finally {
    if (prev === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prev;
  }
});
