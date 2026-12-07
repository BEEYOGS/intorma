import { readFileSync, readdirSync } from "node:fs";
import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { requireAdminPermission } from "@/lib/auth";
import { sql } from "@/lib/db";
import { buildMigrationPlan, toMigrationFile } from "@/lib/migrations";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Endpoint administratif bersifat status-only. Eksekusi migrasi hanya lewat
 * `npm run db:migrate:apply` di lingkungan lokal setelah backup dan approval;
 * admin tidak boleh menjalankan DDL dari browser lagi.
 */
export async function POST() {
  const limited = await guardRate("db_migrate", 5);
  if (limited) return limited;
  if ("error" in (await requireAdminPermission("settings.manage"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const dir = `${process.cwd()}/db/migrations`;
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .map((name) => toMigrationFile(name, readFileSync(`${dir}/${name}`, "utf8")));

  let applied: Array<{ version: string; checksum: string; success: boolean }> = [];
  let initialized = true;
  try {
    applied = (await sql`select version, checksum, success from schema_migrations`) as typeof applied;
  } catch {
    initialized = false;
  }
  const plan = buildMigrationPlan(files, applied);

  const tables: Array<{ name: string }> = [];
  try {
    const rows = await sql.query(
      `select table_name as name from information_schema.tables
       where table_schema = 'public' and table_name in ('wa_outbox', 'order_files', 'schema_migrations')
       order by table_name`,
    );
    for (const row of rows) tables.push({ name: String(row.name) });
  } catch {
    /* pemeriksaan gagal, biarkan kosong */
  }

  return NextResponse.json({
    ok: plan.mismatches.length === 0,
    initialized,
    count: files.length,
    applied: plan.items.filter((item) => item.status === "applied").map((item) => item.version),
    pending: plan.pending.map((item) => item.version),
    mismatches: plan.mismatches.map((item) => item.version),
    tables,
  });
}
