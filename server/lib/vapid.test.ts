/**
 * Web Push harus hidup tanpa menyetel `VAPID_*` di Vercel.
 *
 * Kunci dibuat sekali lalu disimpan di penyimpanan server, karena langganan
 * push yang dibuat browser terikat pada kunci publik saat pendaftaran. Kunci
 * yang dibuat ulang setiap proses akan membuat semua langganan lama ditolak
 * (403) oleh layanan push — jadi "stabil" adalah syarat, bukan kemewahan.
 *
 * Tes ini meniru produksi: NODE_ENV=production tanpa kunci VAPID di env.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-vapid-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.INTORMA_ALLOW_EPHEMERAL_STORE = '1';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'production';
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
delete process.env.VITE_VAPID_PUBLIC_KEY;
delete process.env.VAPID_SUBJECT;

const { resolveVapidKeys, resetVapidCache } = await import('./vapid');

after(async () => {
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  await rm(dataDir, { recursive: true, force: true });
});

/** Kunci publik P-256 tak terkompresi: 65 byte, diawali 0x04. */
function assertValidP256PublicKey(key: string) {
  const raw = Buffer.from(key, 'base64url');
  assert.equal(raw.length, 65, 'kunci publik harus 65 byte');
  assert.equal(raw[0], 0x04, 'kunci publik harus titik tak terkompresi');
}

test('tanpa env VAPID, kunci dibuat dan disimpan di server', async () => {
  const keys = await resolveVapidKeys();
  assert.ok(keys, 'kunci harus tersedia tanpa konfigurasi env');
  assert.equal(keys.source, 'database');
  assertValidP256PublicKey(keys.publicKey);
  assert.match(keys.subject, /^(mailto:|https?:)/);
});

test('kunci tetap sama setelah cache dibuang (persisten, bukan dibuat ulang)', async () => {
  const first = await resolveVapidKeys();
  assert.ok(first);
  resetVapidCache();
  const second = await resolveVapidKeys();
  assert.ok(second);
  assert.equal(second.publicKey, first.publicKey);
  assert.equal(second.privateKey, first.privateKey);
});

test('kunci benar-benar tersimpan di penyimpanan, bukan hanya di memori', async () => {
  const keys = await resolveVapidKeys();
  assert.ok(keys);
  const raw = await readFile(join(dataDir, 'intorma-store.json'), 'utf-8');
  const store = JSON.parse(raw) as { secrets?: Record<string, string> };
  const stored = store.secrets?.vapid_keys;
  assert.ok(stored, 'kunci VAPID harus tersimpan di store');
  const parsed = JSON.parse(stored) as { publicKey: string };
  assert.equal(parsed.publicKey, keys.publicKey);
});

test('env VAPID menang atas kunci tersimpan', async () => {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  process.env.VAPID_PUBLIC_KEY = ecdh.getPublicKey('base64url');
  process.env.VAPID_PRIVATE_KEY = ecdh.getPrivateKey('base64url');
  resetVapidCache();

  const keys = await resolveVapidKeys();
  assert.ok(keys);
  assert.equal(keys.source, 'env');
  assert.equal(keys.publicKey, process.env.VAPID_PUBLIC_KEY);

  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  resetVapidCache();
});
