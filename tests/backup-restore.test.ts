import assert from "node:assert/strict";
import test from "node:test";
import { isSafeRestoreTarget, isSafeTableName, redactUrls } from "../src/lib/backup-restore";

const source = "postgres://ci:ci@127.0.0.1:5432/intorma_ci";

test("target yang sama dengan source ditolak", () => {
  assert.equal(isSafeRestoreTarget(source, source), false);
});

test("database lain pada host yang sama diizinkan", () => {
  assert.equal(
    isSafeRestoreTarget("postgres://ci:ci@127.0.0.1:5432/intorma_restore", source),
    true,
  );
});

test("target Neon ditolak tanpa flag eksplisit", () => {
  const neon = "postgres://user:pass@ep-example.neon.tech/intorma_restore";
  assert.equal(isSafeRestoreTarget(neon, source), false);
  assert.equal(isSafeRestoreTarget(neon, source, true), true);
});

test("URL tidak valid ditolak", () => {
  assert.equal(isSafeRestoreTarget("bukan-url", source), false);
});

test("nama tabel dibatasi agar tidak bisa disuntik", () => {
  assert.equal(isSafeTableName("order_files"), true);
  assert.equal(isSafeTableName('orders"; drop table orders'), false);
});

test("redaksi URL menghapus kredensial dari log", () => {
  const log = `pg_dump failed for ${source}`;
  assert.equal(redactUrls(log, [source]), "pg_dump failed for [redacted]");
});
