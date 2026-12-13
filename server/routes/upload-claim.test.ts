/**
 * Klaim berkas unggahan untuk pesanan baru.
 *
 * Menutup jeda nyata: pada pesanan PERTAMA pelanggan memilih berkas sebelum
 * pesanan ada, sehingga tidak ada baris pesanan yang bisa dijadikan bukti
 * kepemilikan. Solusinya berkas ditandai `claimable` selama jendela singkat
 * dan hanya bisa dipakai SEKALI.
 *
 * Yang diuji di sini adalah sifat-sifat yang membuat jendela itu aman:
 *  - berkas kedaluwarsa tidak bisa diklaim;
 *  - berkas yang sudah diklaim tidak bisa dipakai lagi;
 *  - berkas tanpa tanda claimable (unggahan admin / berkas lama) tidak bisa
 *    diklaim sama sekali;
 *  - berkas TIDAK PERNAH bisa dibaca orang lain hanya karena bisa diklaim.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-upload-claim-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'claim-password';
process.env.ADMIN_SECRET = 'claim-secret-0123456789abcdef';
process.env.UPLOAD_TOKEN_SECRET = 'claim-upload-secret-0123456789';

const { storeRepo } = await import('../store');
const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

const HOUR = 60 * 60 * 1000;

async function seedUpload(code: string, claimableUntil: string | null) {
  await storeRepo.recordUpload({
    code,
    file_name: 'desain.png',
    mime: 'image/png',
    size: 999,
    drive_file_id: 'driveFileId0123456789',
    drive_web_link: null,
  });
  if (claimableUntil) await storeRepo.markUploadClaimable(code, claimableUntil);
}

before(async () => {
  await seedUpload('fresh001', new Date(Date.now() + HOUR).toISOString());
  await seedUpload('expired1', new Date(Date.now() - 1000).toISOString());
  await seedUpload('adminone', null);
  await seedUpload('usedonce', new Date(Date.now() + HOUR).toISOString());
});

test('berkas dalam jendela bisa diklaim sekali', async () => {
  assert.equal(await storeRepo.claimUpload('fresh001', 'INT-A'), true);
  const after = await storeRepo.getUploadByCode('fresh001');
  assert.equal(after?.claimed_by_order, 'INT-A');
});

test('berkas yang sudah diklaim tidak bisa dipakai pesanan lain', async () => {
  assert.equal(await storeRepo.claimUpload('fresh001', 'INT-B'), false);
  const rec = await storeRepo.getUploadByCode('fresh001');
  assert.equal(rec?.claimed_by_order, 'INT-A', 'pemilik pertama tidak boleh berubah');
});

test('berkas kedaluwarsa tidak bisa diklaim', async () => {
  assert.equal(await storeRepo.claimUpload('expired1', 'INT-C'), false);
});

test('berkas tanpa tanda claimable (unggahan admin / berkas lama) tidak bisa diklaim', async () => {
  assert.equal(await storeRepo.claimUpload('adminone', 'INT-D'), false);
});

test('kode berkas yang tidak ada tidak bisa diklaim', async () => {
  assert.equal(await storeRepo.claimUpload('tidakada', 'INT-E'), false);
});

test('bisa diklaim != bisa dibaca: orang lain tetap ditolak membaca berkas', async () => {
  // "usedonce" masih claimable, tetapi belum ada pesanan yang memilikinya.
  const anon = await fetch(`${baseUrl}/api/upload/usedonce`);
  assert.equal(anon.status, 403);
  const stranger = await fetch(`${baseUrl}/api/upload/usedonce`, {
    headers: { 'x-customer-wa': '6281200000001' },
  });
  assert.equal(stranger.status, 403, 'nomor asing tidak boleh membaca berkas yang claimable');
});

test('setelah diklaim pesanan, pemilik pesanan bisa membacanya', async () => {
  const wa = '081200000555';
  const body = {
    serviceId: 'spanduk-flexi',
    name: 'Uji Klaim',
    wa,
    brief: 'Spanduk uji klaim berkas unggahan pelanggan, 300x200 korea 440.',
    widthCm: 300,
    heightCm: 200,
    fileLink: '/api/upload/usedonce?t=apa-saja',
    selected: { bahan: ['korea440'] },
  };
  const created = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal(created.status, 201);
  const rec = await storeRepo.getUploadByCode('usedonce');
  assert.ok(rec?.claimed_by_order, 'pesanan baru harus mengklaim berkas');

  // Pemilik pesanan lolos pemeriksaan akses (Drive mati -> 502, bukan 403).
  const owner = await fetch(`${baseUrl}/api/upload/usedonce`, {
    headers: { 'x-customer-wa': wa },
  });
  assert.notEqual(owner.status, 403, 'pemilik pesanan harus lolos pemeriksaan akses');
});
