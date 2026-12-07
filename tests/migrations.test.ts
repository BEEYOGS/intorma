import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  buildMigrationPlan,
  canRollbackVersion,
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

test("rollback hanya diizinkan untuk migrasi terakhir yang sukses", () => {
  const rows = [
    { version: "2026-01-01-a", checksum: "a", success: true },
    { version: "2026-02-01-b", checksum: "b", success: true },
  ];
  assert.equal(canRollbackVersion("2026-02-01-b", rows), true);
  assert.equal(canRollbackVersion("2026-01-01-a", rows), false);
  assert.equal(canRollbackVersion("2026-03-01-c", rows), false);
  assert.equal(
    canRollbackVersion("2026-02-01-b", [
      ...rows,
      { version: "2026-03-01-c", checksum: "c", success: false },
    ]),
    true,
  );
});

test("semua migrasi yang ada bisa diparsing dan punya pasangan down", () => {
  const dir = new URL("../db/migrations/", import.meta.url);
  const names = readdirSync(dir).filter(
    (item) => item.endsWith(".sql") && !item.endsWith(".down.sql"),
  );
  for (const name of names) {
    const content = readFileSync(new URL(name, dir), "utf8");
    const file = toMigrationFile(name, content);
    assert.ok(file.statements > 0, `${name} tidak menghasilkan statement`);
    assert.match(file.checksum, /^[0-9a-f]{64}$/);
    const downName = `${file.version}.down.sql`;
    const down = readFileSync(new URL(downName, dir), "utf8");
    assert.ok(splitSqlStatements(down).length > 0, `${downName} kosong`);
  }
});
