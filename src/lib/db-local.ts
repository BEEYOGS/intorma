import pg from "pg";

/**
 * Driver TCP hanya untuk CI a11y dengan Postgres sementara. Produksi tetap
 * memakai driver HTTP Neon; jalur ini aktif bila DATABASE_DRIVER=pg.
 */
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 10_000,
});

type LocalSql = ((strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>) & {
  query: (text: string, params?: unknown[]) => Promise<unknown[]>;
  transaction: (queries: Promise<unknown[]>[]) => Promise<unknown[][]>;
};

const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
  const text = strings.reduce(
    (statement, part, index) => statement + part + (index < values.length ? `$${index + 1}` : ""),
    "",
  );
  const result = await pool.query(text, values);
  return result.rows;
}) as LocalSql;

sql.query = async (text, params = []) => (await pool.query(text, params)).rows;
sql.transaction = async () => {
  // Tidak dipakai oleh halaman yang diaudit; gagal keras daripada diam-diam
  // mengabaikan transaksi jika suatu hari dipanggil dari jalur CI.
  throw new Error("Driver pg lokal tidak mendukung transaction array Neon.");
};

export const localSql = sql;
