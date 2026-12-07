import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

/**
 * Backup logikal read-only untuk lingkungan tanpa pg_dump / Neon API key.
 * Tidak menulis database dan tidak menyimpan kredensial ke file.
 */
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diisi. Jalankan dengan --env-file=.env.local");
  process.exit(1);
}

const host = new URL(url).hostname;
if (!host.endsWith(".neon.tech")) {
  console.error(`Backup logikal hanya diizinkan ke Neon (host: ${host}).`);
  process.exit(1);
}

const sql = neon(url);
const quote = (name) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`Nama tabel tidak aman: ${name}`);
  return `"public"."${name}"`;
};

const tables = (await sql`
  select table_name as name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE'
  order by table_name
`).map((row) => String(row.name));

const schema = {};
const data = {};
for (const name of tables) {
  const [columns, constraints, indexes, rows] = await Promise.all([
    sql`
      select column_name as name, data_type, is_nullable, column_default, ordinal_position
      from information_schema.columns
      where table_schema = 'public' and table_name = ${name}
      order by ordinal_position`,
    sql`
      select tc.constraint_type as type, tc.constraint_name as name,
        string_agg(kcu.column_name, ',' order by kcu.ordinal_position) as columns
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
      where tc.table_schema = 'public' and tc.table_name = ${name}
      group by 1, 2
      order by 1, 2`,
    sql.query(
      `select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = $1 order by indexname`,
      [name],
    ),
    sql.query(`select row_to_json(t) as row from ${quote(name)} t`),
  ]);
  schema[name] = { columns, constraints, indexes };
  data[name] = rows.map((row) => row.row);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = join(process.cwd(), "backups");
mkdirSync(dir, { recursive: true });
const file = join(dir, `logical-${stamp}.json`);
const payload = JSON.stringify(
  {
    kind: "in.torma logical backup",
    created_at: new Date().toISOString(),
    host,
    table_count: tables.length,
    row_counts: Object.fromEntries(tables.map((name) => [name, data[name].length])),
    schema,
    data,
  },
  null,
  2,
);
writeFileSync(file, payload, { mode: 0o600 });
console.log(`Backup logikal selesai: ${file}`);
console.log(
  `tabel=${tables.length} baris=${Object.values(data).reduce((sum, rows) => sum + rows.length, 0)} ` +
    `sha256=${createHash("sha256").update(payload).digest("hex")}`,
);
