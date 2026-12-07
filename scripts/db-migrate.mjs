import { readFileSync, readdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import {
  buildMigrationPlan,
  canRollbackVersion,
  splitSqlStatements,
  toMigrationFile,
} from "../src/lib/migrations.ts";

const [command = "status", ...rest] = process.argv.slice(2);
const COMMANDS = new Set([
  "status",
  "plan",
  "dry-run",
  "verify",
  "apply",
  "baseline",
  "rollback-plan",
  "rollback",
]);
if (!COMMANDS.has(command)) {
  console.error(`Perintah tidak dikenal: ${command}. Pilih: ${[...COMMANDS].join(", ")}`);
  process.exit(2);
}

const has = (name) => rest.includes(name);
const arg = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : null;
};

const migrationsDir = new URL("../db/migrations/", import.meta.url);
const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql") && !name.endsWith(".down.sql"))
  .map((name) =>
    toMigrationFile(name, readFileSync(new URL(name, migrationsDir), "utf8")),
  );

function printPlan(plan) {
  for (const item of plan.items) {
    const mark = item.status === "applied" ? "OK     " : item.status === "pending" ? "PENDING" : "DRIFT  ";
    console.log(`${mark} ${item.version}  statements=${item.statements}  sha256=${item.checksum.slice(0, 12)}`);
  }
  console.log(
    `total=${plan.items.length} applied=${plan.items.length - plan.pending.length - plan.mismatches.length} ` +
      `pending=${plan.pending.length} drift=${plan.mismatches.length}`,
  );
}

if (command === "plan" || command === "dry-run") {
  const plan = buildMigrationPlan(files, []);
  printPlan(plan);
  if (command === "dry-run") {
    for (const item of plan.pending) {
      const content = readFileSync(new URL(item.source, migrationsDir), "utf8");
      console.log(`\n--- ${item.version} (${splitSqlStatements(content).length} statements)`);
      for (const statement of splitSqlStatements(content)) console.log(`${statement};\n`);
    }
  }
  console.log("\nMode baca saja: tidak ada perubahan database. Jalankan backup sebelum apply.");
  process.exit(0);
}

if (command === "rollback-plan") {
  const version = arg("--version");
  if (!version) {
    console.error("Tambahkan --version <versi> untuk melihat SQL rollback.");
    process.exit(2);
  }
  const source = `${version}.down.sql`;
  try {
    const content = readFileSync(new URL(source, migrationsDir), "utf8");
    console.log(`--- ${version} rollback (${splitSqlStatements(content).length} statements)`);
    for (const statement of splitSqlStatements(content)) console.log(`${statement};\n`);
  } catch {
    console.error(`Tidak ada catatan rollback untuk ${version} (${source}).`);
    process.exit(1);
  }
  console.log("Mode baca saja: tidak ada perubahan database.");
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL belum diisi. Jalankan dengan --env-file=.env.local");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const host = new URL(process.env.DATABASE_URL).hostname;
const writer = command === "apply" || command === "baseline" || command === "rollback";

if (writer) {
  if (!host.endsWith(".neon.tech")) {
    console.error(`Apply/baseline/rollback hanya diizinkan ke Neon (host: ${host}).`);
    process.exit(1);
  }
  if (!has("--confirm-backup")) {
    console.error("Tambahkan --confirm-backup setelah npm run db:backup / Neon branch snapshot.");
    process.exit(1);
  }
}

async function appliedRows() {
  try {
    return await sql`select version, checksum, success from schema_migrations`;
  } catch (error) {
    if (String(error).toLowerCase().includes("schema_migrations")) return [];
    throw error;
  }
}

const rows = await appliedRows();
const plan = buildMigrationPlan(files, rows);
printPlan(plan);

if (command === "status") process.exit(0);

if (command === "verify") {
  const missing = files.filter((file) => !rows.some((row) => row.version === file.version));
  if (plan.mismatches.length || missing.length) {
    console.error("Verifikasi gagal: checksum berubah atau migrasi belum tercatat.");
    process.exit(1);
  }
  console.log("Verifikasi lulus: seluruh checksum cocok.");
  process.exit(0);
}

if (command === "rollback") {
  const version = arg("--version");
  if (!version) {
    console.error("Tambahkan --version <versi> untuk mencabut satu migrasi terakhir.");
    process.exit(2);
  }
  if (plan.mismatches.length) {
    console.error("Checksum berubah pada migration yang sudah tercatat. Perbaiki dulu, jangan di-rollback.");
    process.exit(1);
  }
  if (!canRollbackVersion(version, rows)) {
    console.error(`Rollback hanya diizinkan untuk migrasi sukses terakhir (bukan ${version}).`);
    process.exit(1);
  }
  const source = `${version}.down.sql`;
  let content;
  try {
    content = readFileSync(new URL(source, migrationsDir), "utf8");
  } catch {
    console.error(`Tidak ada catatan rollback untuk ${version} (${source}).`);
    process.exit(1);
  }
  const statements = splitSqlStatements(content);
  const actor = process.env.MIGRATION_ACTOR || "operator";
  const queries = statements.map((statement) => sql.query(statement));
  queries.push(
    sql.query(`delete from schema_migrations where version = $1`, [version]),
    sql.query(
      `insert into audit_log (actor, action, entity, entity_id, meta)
       values ('system:migration', 'rollback', 'schema_migration', $1, $2::jsonb)`,
      [version, JSON.stringify({ statements: statements.length, actor })],
    ),
  );
  await sql.transaction(queries);
  console.log(`rollback: ${version}`);
  console.log(`Selesai: 1 migrasi dicabut.`);
  process.exit(0);
}

const to = arg("--to");
if (has("--all") === Boolean(to)) {
  console.error("Pilih salah satu: --all atau --to <versi>.");
  process.exit(1);
}
let targets = plan.pending;
if (to) {
  if (!files.some((file) => file.version === to)) {
    console.error(`Versi ${to} tidak ditemukan di db/migrations.`);
    process.exit(1);
  }
  targets = plan.pending.filter((item) => item.version <= to);
}

if (plan.mismatches.length) {
  console.error("Checksum berubah pada migration yang sudah tercatat. Perbaiki/finalisasi dulu, jangan ditimpa.");
  process.exit(1);
}
if (!targets.length) {
  console.log("Tidak ada migrasi baru yang perlu diterapkan.");
  process.exit(0);
}

await sql.query(`
  create table if not exists schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now(),
    applied_by text not null,
    statement_count int not null default 0,
    success boolean not null default true
  )
`);

const actor = process.env.MIGRATION_ACTOR || "operator";
for (const item of targets) {
  if (command === "baseline") {
    await sql.transaction([
      sql.query(
        `insert into schema_migrations (version, checksum, applied_by, statement_count)
         values ($1, $2, $3, $4)
         on conflict (version) do nothing`,
        [item.version, item.checksum, `baseline:${actor}`, item.statements],
      ),
      sql.query(
        `insert into audit_log (actor, action, entity, entity_id, meta)
         values ('system:migration', 'baseline', 'schema_migration', $1, $2::jsonb)`,
        [item.version, JSON.stringify({ checksum: item.checksum, statements: item.statements })],
      ),
    ]);
  } else {
    const content = readFileSync(new URL(item.source, migrationsDir), "utf8");
    const queries = splitSqlStatements(content).map((statement) => sql.query(statement));
    queries.push(
      sql.query(
        `insert into schema_migrations (version, checksum, applied_by, statement_count)
         values ($1, $2, $3, $4)`,
        [item.version, item.checksum, actor, item.statements],
      ),
      sql.query(
        `insert into audit_log (actor, action, entity, entity_id, meta)
         values ('system:migration', 'apply', 'schema_migration', $1, $2::jsonb)`,
        [item.version, JSON.stringify({ checksum: item.checksum, statements: item.statements })],
      ),
    );
    await sql.transaction(queries);
  }
  console.log(`${command}: ${item.version}`);
}

console.log(`Selesai: ${targets.length} migrasi tercatat.`);
