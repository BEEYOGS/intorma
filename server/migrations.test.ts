/**
 * Uji statis berkas migrasi.
 *
 * CATATAN JUJUR: repo ini tidak punya Postgres lokal, Docker, maupun PGlite,
 * sehingga uji ini TIDAK membuktikan SQL-nya dieksekusi oleh Postgres. Yang
 * diuji hanya invarian yang bisa diperiksa tanpa server:
 *   - setiap migrasi punya berkas rollback;
 *   - tidak ada pola destruktif;
 *   - tiap pernyataan aditif dan memakai "if not exists";
 *   - rollback 0001 tidak menghapus tabel.
 *
 * Eksekusi nyata wajib dilakukan pada database staging sebelum produksi
 * (spesifikasi §18.3). Lihat docs/INTORMA_IMPLEMENTATION_PROGRESS.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'db', 'migrations');

const ups = readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort();
const downs = readdirSync(dir).filter((n) => n.endsWith('.down.sql'));

/** Hanya SQL efektif, komentar dibuang agar prosa tidak memicu alarm. */
function statements(sql: string): string[] {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line: string) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s: string) => s.trim())
    .filter(Boolean);
}

test('setiap migrasi punya berkas rollback', () => {
  const missing = ups.filter((n) => !downs.includes(`${n.replace(/\.sql$/, '')}.down.sql`));
  assert.deepEqual(missing, [], `tanpa rollback: ${missing.join(', ')}`);
});

test('tidak ada migrasi destruktif', () => {
  const destructive = /\b(drop\s+table|truncate|drop\s+database|alter\s+column\s+\w+\s+type)\b/i;
  for (const name of ups) {
    const body = statements(readFileSync(path.join(dir, name), 'utf8')).join(';');
    assert.equal(destructive.test(body), false, `${name} memuat pola destruktif`);
  }
});

test('seluruh DDL baseline aditif dan idempoten', () => {
  const body = statements(readFileSync(path.join(dir, '0001-baseline-skema.sql'), 'utf8'));
  const ddl = body.filter((s: string) => /^(create\s+(table|unique\s+index|index)|alter\s+table)/i.test(s));
  assert.ok(ddl.length > 20, `baseline harus memuat DDL, ditemukan ${ddl.length}`);
  for (const statement of ddl) {
    assert.match(
      statement,
      /\bif not exists\b/i,
      `pernyataan tidak idempoten: ${statement.split('\n')[0].slice(0, 60)}`,
    );
  }
});

test('baseline tidak menghapus atau menimpa data', () => {
  const body = statements(readFileSync(path.join(dir, '0001-baseline-skema.sql'), 'utf8')).join(';');
  // `delete from` hanya boleh muncul di berkas rollback, bukan di baseline.
  assert.equal(/delete\s+from/i.test(body), false, 'baseline tidak boleh menghapus baris');
  assert.equal(/\bupdate\s+/i.test(body), false, 'baseline tidak boleh menimpa nilai');
  assert.equal(/\binsert\s+into/i.test(body), false, 'baseline tidak boleh menyemai data');
});

test('rollback 0001 tidak menghapus tabel', () => {
  const body = statements(readFileSync(path.join(dir, '0001-baseline-skema.down.sql'), 'utf8')).join(';');
  assert.equal(/drop\s+table/i.test(body), false, 'rollback baseline tidak boleh menghapus tabel');
  assert.match(body, /delete\s+from\s+schema_migrations/i, 'rollback hanya melepas catatan versi');
});
