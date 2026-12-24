#!/usr/bin/env node
/**
 * Skrip backup JSON database Neon Postgres (aman dijalankan terjadwal via cron / CI).
 *
 * Contoh penggunaan:
 *   DATABASE_URL="postgres://..." node scripts/backup-json.mjs ./backups
 *
 * Tidak pernah mengekspor password_hash atau token sesi admin.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

const outDir = path.resolve(process.argv[2] || './backups');
const TABLES = [
  'orders',
  'order_proofs',
  'services',
  'promo_codes',
  'reviews',
  'inventory_items',
  'inventory_movements',
  'suppliers',
  'purchase_orders',
  'app_settings',
];

const pool = new Pool({ connectionString: databaseUrl });
try {
  const snapshot = {
    meta: { app: 'in.torma', version: 1, exportedAt: new Date().toISOString() },
    tables: {},
  };
  for (const table of TABLES) {
    try {
      const { rows } = await pool.query(`select * from ${table}`);
      snapshot.tables[table] = rows;
    } catch (err) {
      snapshot.tables[table] = { skipped: true, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  await fs.mkdir(outDir, { recursive: true });
  const stamp = snapshot.meta.exportedAt.slice(0, 10);
  const outPath = path.join(outDir, `intorma-backup-${stamp}.json`);
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`Backup tersimpan: ${outPath}`);
} finally {
  await pool.end();
}
