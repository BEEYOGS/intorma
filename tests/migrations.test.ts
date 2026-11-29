import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  buildMigrationPlan,
  migrationChecksum,
  normalizeSql,
  splitSqlStatements,
  toMigrationFile,
} from "../src/lib/migrations";

test("checksum stabil terhadap CRLF dan BOM", () => {
  assert.equal(normalizeSql("\uFEFFalter table a add column b int;\r\n"), "alter table a add column b int;");
  assert.equal(migrationChecksum("a\r\nb;"), migrationChecksum("a\nb;"));
  assert.notEqual(migrationChecksum("a\nb;"), migrationChecksum("a\nc;"));
});

test("pemotong statement menjaga body PL/pgSQL", () => {
  const sql = `create table a (id int);
create or replace function f() returns trigger as $$
begin if true then return old; end if; end $$ language plpgsql;
create index a_id on a(id);`;
  const statements = splitSqlStatements(sql);
  assert.equal(statements.length, 3);
  assert.match(statements[1], /returns trigger as \$\$/);
  assert.match(statements[1], /language plpgsql/);
});

test("penanda -- STATEMENT memisahkan migrasi eksplisit", () => {
  const sql = `-- komentar
-- STATEMENT
alter table a add column b int;

-- STATEMENT
create index a_b on a(b);`;
  assert.deepEqual(splitSqlStatements(sql), [
    "alter table a add column b int",
    "create index a_b on a(b)",
  ]);
});

test("rencana migrasi terurut dan mendeteksi drift", () => {
  const old = toMigrationFile("2026-01-01-a.sql", "alter table a add column x int;");
  const next = toMigrationFile("2026-02-01-b.sql", "alter table b add column y int;");
  const plan = buildMigrationPlan([next, old], [
    { version: old.version, checksum: old.checksum, success: true },
    { version: next.version, checksum: "berubah", success: true },
  ]);
  assert.deepEqual(plan.items.map((item) => item.version), [old.version, next.version]);
  assert.deepEqual(plan.pending, []);
  assert.deepEqual(plan.mismatches.map((item) => item.version), [next.version]);
  assert.equal(
    buildMigrationPlan([old, next], []).pending.length,
    2,
  );
});

test("semua migrasi yang ada bisa diparsing", () => {
  const dir = new URL("../db/migrations/", import.meta.url);
  for (const name of readdirSync(dir).filter((item) => item.endsWith(".sql"))) {
    const content = readFileSync(new URL(name, dir), "utf8");
    const file = toMigrationFile(name, content);
    assert.ok(file.statements > 0, `${name} tidak menghasilkan statement`);
    assert.match(file.checksum, /^[0-9a-f]{64}$/);
  }
});
