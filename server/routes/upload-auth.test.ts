/**
 * Keamanan Google Drive upload — dua lubang yang ditemukan saat mendesain
 * lampiran chat (Phase 7).
 *
 * Keduanya sudah ada SEBELUM pekerjaan lampiran, dan akan diwarisi oleh fitur
 * apa pun yang memakai `/api/drive/*`. Karena itu diperbaiki lebih dulu.
 *
 * Lubang 1 — `/api/upload/session` anonim:
 *   Siapa pun bisa meminta token sesi upload tanpa login. Token itu lalu dipakai
 *   `/api/drive/init-upload` untuk membuat sesi upload resumable **di folder
 *   Drive milik studio** (service account). Artinya orang luar bisa menitipkan
 *   file apa pun ke Drive studio, dan studio yang menanggung kuota.
 *
 * Lubang 2 — `/api/upload/:code` tanpa autentikasi:
 *   Kode dibuat dari 6 karakter sesi + timestamp base36, dan endpoint menyajikan
 *   file apa pun hanya berdasarkan kode itu. Bukti pembayaran pelanggan bisa
 *   dibaca siapa pun yang menebak/mendapat kodenya.
 *
 * Prinsip yang dipakai: pemanggil harus **sudah terautentikasi sebagai admin
 * atau pelanggan** sebelum mendapat sesi upload. Anonymous ditolak.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-upload-auth-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'upload-auth-password';
process.env.ADMIN_SECRET = 'upload-auth-secret-0123456789abcdef';
process.env.UPLOAD_TOKEN_SECRET = 'upload-auth-token-secret-0123456789';

const { createApiApp } = await import('../app');
const { storeRepo } = await import('../store');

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

/** Sesi upload untuk pelanggan yang benar-benar punya pesanan. */
async function customerWithOrder(): Promise<string> {
  const wa = '081200000911';
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name: 'Uji Upload',
      wa,
      brief: 'Spanduk uji keamanan upload, ukuran 300x200 bahan korea 440.',
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(res.status, 201, 'pesanan uji harus terbuat');
  return wa;
}

test('sesi upload anonim ditolak — mencegah orang luar menitipkan file ke Drive studio', async () => {
  const res = await fetch(`${baseUrl}/api/upload/session`);
  // 503 dianggap sah hanya bila Drive memang mati di lingkungan ini; di tes
  // Drive tidak dikonfigurasi, jadi kita cek urutan: 401/403 harus menang.
  assert.ok(
    res.status === 401 || res.status === 403,
    `anonim tidak boleh mendapat sesi upload, dapat ${res.status}`,
  );
});

test('pelanggan berpesan boleh meminta sesi upload', async () => {
  const wa = await customerWithOrder();
  const res = await fetch(`${baseUrl}/api/upload/session`, { headers: { 'x-customer-wa': wa } });
  // Drive tidak aktif di tes -> 503, tetapi identitas sudah lolos.
  assert.ok(
    [200, 503].includes(res.status),
    `pelanggan sah harus lolos auth, dapat ${res.status}`,
  );
});

test('nomor WA valid (termasuk pelanggan BARU tanpa pesanan) boleh unggah berkas pertama', async () => {
  // Regresi yang diperbaiki: pelanggan pertama kali memilih berkas cetak
  // SEBELUM pesanan dibuat, jadi melarangnya berarti mematahkan alur nyata.
  const res = await fetch(`${baseUrl}/api/upload/session`, {
    headers: { 'x-customer-wa': '6281299999999' },
  });
  assert.ok([200, 503].includes(res.status), `nomor valid harus lolos auth, dapat ${res.status}`);
});

test('nomor WA kosong tetap ditolak', async () => {
  const res = await fetch(`${baseUrl}/api/upload/session`, {
    headers: { 'x-customer-wa': '' },
  });
  assert.equal(res.status, 403);
});

test('file upload atasan tidak bisa diambil anonim lewat kodenya', async () => {
  await storeRepo.recordUpload({
    code: 'userahs123',
    file_name: 'bukti-transfer.jpg',
    mime: 'image/jpeg',
    size: 1234,
    drive_file_id: 'fakeDriveFileId123456',
    drive_web_link: 'https://drive.example/x',
  });
  const anon = await fetch(`${baseUrl}/api/upload/userahs123`);
  assert.ok(
    anon.status === 401 || anon.status === 403 || anon.status === 404,
    `anonim tidak boleh membaca file pelanggan, dapat ${anon.status}`,
  );
});

test('tanda tangan palsu ditolak', async () => {
  const res = await fetch(`${baseUrl}/api/upload/userahs123?t=palsu-tanda-tangan-palsu-1234567`);
  assert.equal(res.status, 403);
});

test('tautan bertanda tangan sah melewati pemeriksaan akses', async () => {
  // Tanda tangan sah dibuat server saat finalize; di sini dibuat langsung.
  const { uploadFileAccessToken } = await import('../gateways/drive');
  const token = uploadFileAccessToken('userahs123');
  const res = await fetch(`${baseUrl}/api/upload/userahs123?t=${token}`);
  // Drive tidak dikonfigurasi di tes, jadi setelah lolos akses hasilnya 502.
  // Yang penting: bukan 403.
  assert.notEqual(res.status, 403, 'tanda tangan sah tidak boleh ditolak sebagai tidak berwenang');
});

test('tanda tangan berlaku untuk kodenya sendiri, bukan kode lain', async () => {
  const { uploadFileAccessToken } = await import('../gateways/drive');
  const tokenForOther = uploadFileAccessToken('kode-lain-xyz');
  const res = await fetch(`${baseUrl}/api/upload/userahs123?t=${tokenForOther}`);
  assert.equal(res.status, 403, 'tanda tangan kode lain tidak boleh membuka file ini');
});
