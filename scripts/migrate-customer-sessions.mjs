import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL belum diisi. Jalankan dengan --env-file=.env.local");
  process.exit(1);
}

const host = new URL(process.env.DATABASE_URL).hostname;
if (!host.endsWith(".neon.tech")) {
  console.error(`Migration ini hanya boleh dijalankan ke Neon (host saat ini: ${host}).`);
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const before = Number((await sql`select count(*)::int as n from customers`)[0]?.n ?? 0);

const raw = readFileSync(
  new URL("../db/migrations/2026-11-29-customer-session-version.sql", import.meta.url),
  "utf8",
);
const statements = raw
  .split(/;\s*\n/)
  .map((chunk) =>
    chunk
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim(),
  )
  .filter(Boolean);

for (const statement of statements) await sql.query(statement);

const after = Number((await sql`select count(*)::int as n from customers`)[0]?.n ?? 0);
if (before !== after) {
  console.error(`Jumlah baris pelanggan berubah (${before} -> ${after}). Periksa manual.`);
  process.exit(1);
}

const column = (await sql`
  select data_type, column_default, is_nullable
  from information_schema.columns
  where table_schema = current_schema()
    and table_name = 'customers'
    and column_name = 'token_version'
`)[0];
if (!column) {
  console.error("Kolom customers.token_version tidak ditemukan setelah migrasi.");
  process.exit(1);
}

console.log(
  `Migrasi selesai: ${statements.length} pernyataan, ${column.data_type} ` +
    `default ${column.column_default ?? "null"}, nullable=${column.is_nullable}. ` +
    `Baris pelanggan ${before} -> ${after}.`,
);
