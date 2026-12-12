#!/usr/bin/env node
/**
 * Runner migrasi aditif untuk in.torma.
 *
 * LATAR BELAKANG (audit F-1):
 * Skema produksi saat ini dibuat oleh `ensureNeonSchema()` di `server/store.ts`
 * (43 statement DDL idempoten, semua `if not exists`). `db/schema.sql` TIDAK
 * dipakai kode dan sudah menyimpang dari kenyataan. Runner ini tidak menggantikan
 * mekanisme tersebut pada rilis ini — ia menambahkan riwayat versi yang selama
 * ini tidak ada, supaya perubahan skema berikutnya bisa diaudit dan dibalik.
 *
 * ATURAN:
 *  - Hanya operasi aditif (create ... if not exists, add column if not exists,
 *    create index if not exists). DROP/TRUNCATE ditolak.
 *  - `apply` memerlukan --confirm-backup dan mencatat ke `schema_migrations`.
 *  - `plan`, `status`, dan `rollback-plan` bersifat baca-saja.
 *
 * PEMAKAIAN:
 *   node scripts/db-migrate.mjs status          # riwayat + berkas di disk
 *   node scripts/db-migrate.mjs plan            # apa yang akan dijalankan
 *   node scripts/db-migrate.mjs apply --confirm-backup
 *   node scripts/db-migrate.mjs rollback-plan --version 0001
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'db', 'migrations');

/** Pola DESTRUKTIF yang selalu ditolak, bahkan di berkas .down.sql non-apply. */
const DESTRUCTIVE = /\b(drop\s+table|truncate|drop\s+database|alter\s+column\s+\w+\s+type)\b/i;

function listFiles(suffix) {
  if (!fs.existsSync(migrationsDir)) return [];
  return fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(suffix))
    .sort();
}

function versionOf(name) {
  return name.split('-')[0];
}

function readMigration(name) {
  const body = fs.readFileSync(path.join(migrationsDir, name), 'utf8');
  return {
    name,
    version: versionOf(name),
    body,
    checksum: crypto.createHash('sha256').update(body).digest('hex').slice(0, 12),
    destructive: DESTRUCTIVE.test(stripComments(body)),
  };
}

/** Abaikan komentar agar kalimat seperti "jangan truncate" tidak memicu alarm. */
function stripComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
}

async function connect() {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    console.error('DATABASE_URL kosong. Perintah yang menyentuh database tidak bisa dijalankan.');
    console.error('Alternatif baca-saja tanpa DB: node scripts/db-migrate.mjs plan');
    process.exit(2);
  }
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: url, max: 1 });
  await client.connect();
  return client;
}

async function appliedVersions(client) {
  try {
    const { rows } = await client.query('select version, checksum, applied_at from schema_migrations order by version');
    return rows;
  } catch (error) {
    if (/does not exist/i.test(String(error))) return [];
    throw error;
  }
}

const files = listFiles('.sql').filter((name) => !name.endsWith('.down.sql')).map(readMigration);
const rollbacks = listFiles('.down.sql');

/** Setiap migrasi wajib punya berkas rollback (spesifikasi §17 acceptance). */
function missingRollbacks() {
  return files.filter((m) => !rollbacks.includes(`${m.name.replace(/\.sql$/, '')}.down.sql`)).map((m) => m.name);
}

async function commandStatus() {
  console.log(`${files.length} berkas migrasi di db/migrations, ${rollbacks.length} berkas rollback`);
  const gaps = missingRollbacks();
  if (gaps.length) {
    console.log(`\nPERINGATAN: tanpa berkas .down.sql: ${gaps.join(', ')}`);
  }
  const client = await connect();
  try {
    const applied = await appliedVersions(client);
    console.log(`\nTercatat di schema_migrations: ${applied.length}`);
    const appliedByVersion = new Map(applied.map((row) => [row.version, row]));
    for (const migration of files) {
      const record = appliedByVersion.get(migration.version);
      const state = record ? 'APPLIED' : 'PENDING';
      const drift = record && record.checksum !== migration.checksum ? '  <-- CHECKSUM BERBEDA' : '';
      console.log(`  ${state.padEnd(7)} ${migration.name}${drift}`);
    }
    const unknown = applied.filter((row) => !files.some((m) => m.version === row.version));
    if (unknown.length) {
      console.log(`\n  Tercatat tetapi berkasnya tidak ada: ${unknown.map((r) => r.version).join(', ')}`);
    }
  } finally {
    await client.end();
  }
}

async function commandPlan() {
  if (!files.length) {
    console.log('Belum ada berkas migrasi di db/migrations/.');
  }
  const gaps = missingRollbacks();
  if (gaps.length) {
    console.error(`Rollback wajib ada untuk setiap migrasi. Hilang: ${gaps.join(', ')}`);
    process.exit(1);
  }
  const destructive = files.filter((m) => m.destructive);
  if (destructive.length) {
    console.error(`Migrasi destruktif ditolak: ${destructive.map((m) => m.name).join(', ')}`);
    process.exit(1);
  }
  console.log(`${files.length} migrasi aditif, ${rollbacks.length} rollback, pola destruktif: tidak ada`);
  for (const migration of files) {
    const statements = stripComments(migration.body).split(';').filter((s) => s.trim()).length;
    console.log(`  ${migration.version}  ${migration.name}  statements=${statements} sha256=${migration.checksum}`);
  }
  console.log('\nRencana ini baca-saja. Untuk menerapkan: apply --confirm-backup');
}

function commandRollbackPlan(version) {
  if (!version) {
    console.error('Pemakaian: rollback-plan --version <versi>');
    process.exit(2);
  }
  const target = files.find((m) => m.version === version);
  if (!target) {
    console.error(`Versi ${version} tidak ditemukan di db/migrations/.`);
    process.exit(1);
  }
  const downFile = `${target.name.replace(/\.sql$/, '')}.down.sql`;
  if (!rollbacks.includes(downFile)) {
    console.error(`Rollback untuk ${target.name} tidak ada (${downFile}).`);
    process.exit(1);
  }
  console.log(`Rencana rollback ${version} (${target.name})`);
  console.log('Jalankan HANYA setelah backup. Baca berkasnya dan periksa manual:\n');
  console.log(fs.readFileSync(path.join(migrationsDir, downFile), 'utf8'));
}

async function commandApply(confirmed) {
  if (!confirmed) {
    console.error('apply menulis ke database. Wajibkan --confirm-backup setelah backup terverifikasi.');
    process.exit(2);
  }
  const gaps = missingRollbacks();
  if (gaps.length) {
    console.error(`Rollback wajib ada. Hilang: ${gaps.join(', ')}`);
    process.exit(1);
  }
  const destructive = files.filter((m) => m.destructive);
  if (destructive.length) {
    console.error(`Migrasi destruktif ditolak: ${destructive.map((m) => m.name).join(', ')}`);
    process.exit(1);
  }
  const client = await connect();
  try {
    await client.query(`create table if not exists schema_migrations (
      version text primary key,
      checksum text not null,
      applied_at timestamptz not null default now(),
      applied_by text not null,
      statement_count int not null default 0,
      success boolean not null default true
    )`);
    const applied = await appliedVersions(client);
    const appliedByVersion = new Map(applied.map((row) => [row.version, row]));
    const actor = (process.env.DATABASE_MIGRATOR || process.env.USER || 'unknown').slice(0, 60);
    let ran = 0;
    for (const migration of files) {
      const record = appliedByVersion.get(migration.version);
      if (record) {
        if (record.checksum !== migration.checksum) {
          console.error(`Checksum ${migration.version} berbeda dari yang tercatat — hentikan.`);
          process.exit(1);
        }
        continue;
      }
      const statements = stripComments(migration.body).split(';').filter((s) => s.trim()).length;
      console.log(`  apply ${migration.version} ${migration.name} (${statements} statement)`);
      await client.query('begin');
      try {
        await client.query(migration.body);
        await client.query(
          'insert into schema_migrations (version, checksum, applied_by, statement_count) values ($1,$2,$3,$4)',
          [migration.version, migration.checksum, actor, statements],
        );
        await client.query('commit');
        ran += 1;
      } catch (error) {
        await client.query('rollback');
        console.error(`Gagal di ${migration.name}: ${String(error).slice(0, 200)}`);
        process.exit(1);
      }
    }
    console.log(ran ? `\n${ran} migrasi diterapkan.` : '\nTidak ada migrasi baru.');
  } finally {
    await client.end();
  }
}

const [command, ...rest] = process.argv.slice(2);
const versionArg = rest.includes('--version') ? rest[rest.indexOf('--version') + 1] : '';

switch (command) {
  case 'plan':
    await commandPlan();
    break;
  case 'status':
    await commandStatus();
    break;
  case 'rollback-plan':
    commandRollbackPlan(versionArg);
    break;
  case 'apply':
    await commandApply(rest.includes('--confirm-backup'));
    break;
  default:
    console.log('Perintah: status | plan | apply --confirm-backup | rollback-plan --version <versi>');
    process.exit(command ? 2 : 0);
}
