import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isSafeRestoreTarget,
  isSafeTableName,
  redactUrls,
  stripUnsupportedSettings,
} from "../src/lib/backup-restore";

/**
 * Restore drill tanpa produksi: dump baseline, pulihkan ke database sementara,
 * lalu bandingkan jumlah baris per tabel. Tidak pernah menimpa source database.
 */
const source = process.env.SOURCE_DATABASE_URL ?? "";
const target = process.env.RESTORE_DATABASE_URL ?? "";
const allowNeon = process.env.ALLOW_NEON_RESTORE === "1";

function fail(message) {
  // GitHub Actions menampilkan baris ::error:: sebagai anotasi, jadi sebab
  // kegagalan tetap terlihat tanpa membuka seluruh log job.
  const annotation = String(message).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  console.error(`::error::${annotation}`);
  process.exit(1);
}

if (!isSafeRestoreTarget(target, source, allowNeon)) {
  fail(
    "Target restore tidak aman: sama dengan source, URL tidak valid, atau Neon " +
      "tanpa ALLOW_NEON_RESTORE=1.",
  );
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  if (result.status !== 0) {
    const stderr = redactUrls(String(result.stderr ?? ""), [source, target]).trim();
    throw new Error(`${command} keluar dengan kode ${result.status}${stderr ? `: ${stderr}` : ""}`);
  }
  return String(result.stdout ?? "");
}

const dir = mkdtempSync(join(tmpdir(), "intorma-restore-"));
const dump = join(dir, "source.sql");

try {
  run("pg_dump", [source, "-f", dump, "--no-owner", "--no-acl"]);
  const rawDump = readFileSync(dump, "utf8");
  const digest = createHash("sha256").update(rawDump).digest("hex");
  const compatibleDump = join(dir, "source-compatible.sql");
  writeFileSync(compatibleDump, stripUnsupportedSettings(rawDump));
  console.log(`Dump sumber: sha256=${digest}`);

  run("psql", [
    target,
    "-v",
    "ON_ERROR_STOP=1",
    "-q",
    "-c",
    "drop schema if exists public cascade; create schema public;",
  ]);
  run("psql", [target, "-v", "ON_ERROR_STOP=1", "-q", "-f", compatibleDump]);

  const listed = run("psql", [
    source,
    "-Atc",
    "select table_name from information_schema.tables " +
      "where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name",
  ]);
  const tables = listed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!tables.length) fail("Tidak ada tabel untuk diverifikasi.");

  let failed = 0;
  for (const table of tables) {
    if (!isSafeTableName(table)) fail(`Nama tabel tidak aman: ${table}`);
    const before = run("psql", [source, "-Atc", `select count(*) from "${table}"`]).trim();
    const after = run("psql", [target, "-Atc", `select count(*) from "${table}"`]).trim();
    const ok = before === after;
    if (!ok) failed += 1;
    console.log(`${ok ? "PASS" : "FAIL"} ${table}: source=${before} restore=${after}`);
  }

  if (failed > 0) fail(`Restore drill gagal: ${failed} tabel berbeda.`);
  console.log(`Restore drill OK (${tables.length} tabel).`);
} catch (error) {
  fail(`Restore drill gagal: ${String(error).slice(0, 500)}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
