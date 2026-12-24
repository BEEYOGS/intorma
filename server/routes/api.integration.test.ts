/**
 * Uji integrasi HTTP untuk endpoint yang menegakkan aturan bisnis:
 * - POST /api/quote  → harga dihitung server, bukan dari browser
 * - GET  /api/orders/:code → kepemilikan pesanan & anti-enumerasi
 *
 * Store diarahkan ke direktori sementara supaya data dev (.data) tidak tersentuh.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { calculateQuote } from '../../src/lib/pricing';
import { INITIAL_SERVICES } from '../../src/lib/catalog-data';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-api-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'qc-integration-password';
process.env.ADMIN_SECRET = 'qc-integration-secret-0123456789abcdef';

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

interface QuotePayload {
  serviceId: string;
  serviceName: string;
  price: number;
  subtotal: number;
  discount: number;
  total: number;
  promoCode: string | null;
  promoError: string | null;
  unit: string;
  lines: Array<{ label: string; amount: number }>;
  snapshot: { summary: string; total: number };
}

interface ApiError {
  error?: string;
  needsWa?: boolean;
  priceOnRequest?: boolean;
}

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;
  return { status: response.status, body, headers: response.headers };
}

async function quote(payload: Record<string, unknown>) {
  return call('/api/quote', { method: 'POST', body: JSON.stringify(payload) });
}

const service = (id: string) => {
  const found = INITIAL_SERVICES.find((candidate) => candidate.id === id);
  assert.ok(found, `layanan ${id} harus ada di katalog awal`);
  return found;
};

test('POST /api/quote menolak permintaan tanpa serviceId', async () => {
  const result = await quote({});
  assert.equal(result.status, 400);
  assert.match((result.body as ApiError).error ?? '', /serviceId/i);
});

test('POST /api/quote menolak layanan yang tidak dikenal', async () => {
  const result = await quote({ serviceId: 'layanan-hantu' });
  assert.equal(result.status, 404);
});

test('POST /api/quote memakai mesin harga yang sama dengan kalkulator klien', async () => {
  const input = { widthCm: 300, heightCm: 200, selected: { bahan: ['korea440'] } };
  const expected = calculateQuote(service('spanduk-flexi'), input);
  assert.ok(expected.price != null);

  const result = await quote({ serviceId: 'spanduk-flexi', ...input });
  assert.equal(result.status, 200);
  const { quote: payload } = result.body as { quote: QuotePayload };

  assert.equal(payload.price, expected.price);
  assert.equal(payload.total, expected.price);
  assert.equal(payload.discount, 0);
  assert.equal(payload.snapshot.total, expected.price);
  assert.ok(payload.snapshot.summary.length > 0);
  assert.equal(
    payload.lines.reduce((sum, line) => sum + line.amount, 0),
    payload.price,
    'rincian baris harus berjumlah sama dengan total harga',
  );
});

test('POST /api/quote menegakkan minimum jumlah dari katalog', async () => {
  const tooFew = await quote({ serviceId: 'stiker-label', qty: 10 });
  assert.equal(tooFew.status, 400);
  assert.match((tooFew.body as ApiError).error ?? '', /minimal 100 lembar/i);

  const valid = await quote({ serviceId: 'stiker-label', qty: 100 });
  assert.equal(valid.status, 200);
  const { quote: payload } = valid.body as { quote: QuotePayload };
  assert.equal(payload.total, 100 * Number(service('stiker-label').price_from));
});

test('POST /api/quote menghitung promo di server dan tidak memercayai klien', async () => {
  const discounted = await quote({
    serviceId: 'spanduk-flexi',
    widthCm: 300,
    heightCm: 200,
    selected: { bahan: ['korea440'] },
    promoCode: 'hemat10',
  });
  assert.equal(discounted.status, 200);
  const { quote: payload } = discounted.body as { quote: QuotePayload };
  assert.equal(payload.promoCode, 'HEMAT10');
  assert.equal(payload.discount, Math.round(payload.price * 0.1));
  assert.equal(payload.total, payload.price - payload.discount);

  const invalid = await quote({ serviceId: 'stiker-label', qty: 100, promoCode: 'TIDAKADA' });
  assert.equal(invalid.status, 200);
  const { quote: invalidPayload } = invalid.body as { quote: QuotePayload };
  assert.equal(invalidPayload.discount, 0);
  assert.ok(invalidPayload.promoError);
});

test('POST /api/quote menandai layanan yang harganya sesuai brief', async () => {
  const result = await quote({ serviceId: 'lain' });
  assert.equal(result.status, 422);
  assert.equal((result.body as ApiError).priceOnRequest, true);
});

test('pelacakan pesanan menolak permintaan tanpa identitas, salah nomor, dan kode asing', async () => {
  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name: 'Uji Integrasi',
      wa: '081234567890',
      brief: 'Spanduk uji integrasi ukuran 300x200 bahan korea 440.',
      widthCm: 300,
      heightCm: 200,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string; price: number; wa: string } };
  assert.match(order.code, /^INT-[A-Z0-9]+$/);

  const anonymous = await call(`/api/orders/${order.code}`);
  assert.equal(anonymous.status, 401);
  assert.equal((anonymous.body as ApiError).needsWa, true);

  const wrongWa = await call(`/api/orders/${order.code}`, {
    headers: { 'x-customer-wa': '081299999999' },
  });
  assert.equal(wrongWa.status, 404);

  const unknownCode = await call('/api/orders/INT-999999999', {
    headers: { 'x-customer-wa': '081299999999' },
  });
  assert.equal(unknownCode.status, 404);
  assert.equal(
    (wrongWa.body as ApiError).error,
    (unknownCode.body as ApiError).error,
    'pesan 404 harus seragam agar kode pesanan tidak bisa ditebak',
  );

  const owner = await call(`/api/orders/${order.code}`, {
    headers: { 'x-customer-wa': '081234567890' },
  });
  assert.equal(owner.status, 200);
  assert.equal(owner.headers.get('cache-control'), 'no-store');
  const tracked = (owner.body as { order: Record<string, unknown> }).order;
  assert.equal(tracked.code, order.code);
  assert.equal('internal_note' in tracked, false, 'catatan internal tidak boleh ikut terkirim');
});

test('gerbang QC memblokir penyelesaian, mencatat rework/waste, dan tidak bisa dilewati aksi massal', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Gerbang QC',
      wa: '081234567891',
      brief: 'Pesanan untuk menguji gerbang QC akhir.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string; qc: { status: string } } };
  assert.equal(order.qc.status, 'belum', 'pesanan baru wajib melewati QC');

  const designReady = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      workflow: {
        design_stage: 'siap',
        designer: 'Dinda',
        folder_url: 'https://drive.google.com/drive/folders/uji-qc',
        preflight_note: 'File 300 DPI, bleed 3 mm',
      },
    }),
  });
  assert.equal(designReady.status, 200);

  // Gate pembayaran adalah aturan uang (tidak bisa di-force). Tandai lunas dulu agar
  // tes ini fokus menguji gate QC, bukan gate pembayaran.
  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);

  const earlyFinish = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai', forceStatus: true }),
  });
  assert.equal(earlyFinish.status, 409);
  assert.match((earlyFinish.body as ApiError).error ?? '', /QC/i);

  const reworkWithoutNote = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'rework' } }),
  });
  assert.equal(reworkWithoutNote.status, 400);
  assert.match((reworkWithoutNote.body as ApiError).error ?? '', /rework/i);

  const rework = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      qc: {
        status: 'rework',
        note: 'Warna aksen bergeser dari brief',
        waste_qty: 3,
        waste_unit: 'lembar',
        waste_note: 'Sisa cetak percobaan',
      },
    }),
  });
  assert.equal(rework.status, 200);
  const reworkOrder = (rework.body as { order: { qc: { status: string; rework_count: number; waste_qty: number; waste_unit: string } } }).order;
  assert.equal(reworkOrder.qc.status, 'rework');
  assert.equal(reworkOrder.qc.rework_count, 1);
  assert.equal(reworkOrder.qc.waste_qty, 3);
  assert.equal(reworkOrder.qc.waste_unit, 'lembar');

  const stillBlocked = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai', forceStatus: true }),
  });
  assert.equal(stillBlocked.status, 409);
  assert.match((stillBlocked.body as ApiError).error ?? '', /rework/i);

  const passed = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'lolos', note: 'Sudah diperbaiki dan dicek ulang' } }),
  });
  assert.equal(passed.status, 200);
  const passedOrder = (passed.body as { order: { qc: { status: string; checked_at: string | null } } }).order;
  assert.equal(passedOrder.qc.status, 'lolos');
  assert.ok(passedOrder.qc.checked_at);

  const finished = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai', forceStatus: true }),
  });
  assert.equal(finished.status, 200);
  assert.equal((finished.body as { order: { status: string } }).order.status, 'selesai');

  const editClosed = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'rework', note: 'Coba ubah setelah selesai' } }),
  });
  assert.equal(editClosed.status, 409);
  assert.match((editClosed.body as ApiError).error ?? '', /Dikerjakan/i);

  const second = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Bulk QC',
      wa: '081234567892',
      brief: 'Pesanan kedua untuk menguji aksi massal.',
      designAck: true,
    }),
  });
  assert.equal(second.status, 201);
  const secondOrder = (second.body as { order: { code: string } }).order;

  const secondDesignReady = await call(`/api/admin/orders/${secondOrder.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      workflow: {
        design_stage: 'siap',
        designer: 'Bagas',
        folder_url: 'https://drive.google.com/drive/folders/uji-bulk-qc',
        preflight_note: 'File siap',
      },
    }),
  });
  assert.equal(secondDesignReady.status, 200);

  // Gate pembayaran berlaku juga di bulk; tandai lunas agar kasus ini menguji gate QC.
  const secondPaid = await call(`/api/admin/orders/${secondOrder.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(secondPaid.status, 200);

  const bulk = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes: [secondOrder.code], status: 'selesai' }),
  });
  assert.equal(bulk.status, 409);
  assert.match((bulk.body as ApiError).error ?? '', /QC/i);
});

test('gerbang pembayaran memblokir produksi sebelum pembayaran terkonfirmasi', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Gerbang Bayar',
      wa: '081234567892',
      brief: 'Pesanan untuk menguji gerbang pembayaran.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string; paid: boolean; payment_status: string } };
  assert.equal(order.paid, false);

  const blockedWork = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(blockedWork.status, 409);
  assert.match((blockedWork.body as ApiError).error ?? '', /Pembayaran belum terkonfirmasi/i);

  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);

  const allowWork = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(allowWork.status, 200);
  const worked = (allowWork.body as { order: { status: string; paid: boolean } }).order;
  assert.equal(worked.status, 'dikerjakan');
  assert.equal(worked.paid, true);
});

test('gerbang proof memblokir selesai saat proof menunggu atau diminta revisi', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };
  const wa = '081234567893';

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Gerbang Proof',
      wa,
      brief: 'Pesanan untuk menguji gerbang proof.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Bayar dulu, baru ubah status: gate pembayaran membaca status existing (bukan body yang sama).
  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);
  const toWork = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(toWork.status, 200);

  // Siapkan workflow desain agar gate proof yang diuji, bukan gate workflow.
  const designReady = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      workflow: {
        design_stage: 'siap',
        designer: 'Dinda',
        folder_url: 'https://drive.google.com/drive/folders/uji-proof',
        preflight_note: 'File 300 DPI, bleed 3 mm',
      },
    }),
  });
  assert.equal(designReady.status, 200);

  // Studio kirim proof.
  const proofRes = await call(`/api/orders/${order.code}/proofs`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      fileLink: 'https://drive.google.com/file/d/proof-uji-1/view',
      note: 'Proof versi pertama',
    }),
  });
  assert.equal(proofRes.status, 201);
  const proofBody = proofRes.body as { proof: { id: string; status: string; version: number } };
  assert.equal(proofBody.proof.status, 'menunggu');
  assert.equal(proofBody.proof.version, 1);

  // Proof masih menunggu -> tidak boleh selesai.
  const blockedPending = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai' }),
  });
  assert.equal(blockedPending.status, 409);
  assert.match((blockedPending.body as ApiError).error ?? '', /menunggu persetujuan pelanggan/i);

  // Pelanggan minta revisi.
  const revise = await call(`/api/orders/${order.code}/proofs/${proofBody.proof.id}/decision`, {
    method: 'POST',
    headers: { 'x-customer-wa': wa },
    body: JSON.stringify({ decision: 'revisi', feedback: 'Tolong perbaiki warna logo.' }),
  });
  assert.equal(revise.status, 200);

  // Proof revisi -> tetap tidak boleh selesai.
  const blockedRevision = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai' }),
  });
  assert.equal(blockedRevision.status, 409);
  assert.match((blockedRevision.body as ApiError).error ?? '', /masih meminta revisi/i);
});

test('gerbang pembayaran tidak bisa dilewati forceStatus', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Force Bayar',
      wa: '081234567894',
      brief: 'Pesanan uji forceStatus tidak boleh lewati pembayaran.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  const forced = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan', forceStatus: true }),
  });
  assert.equal(forced.status, 409);
  assert.match((forced.body as ApiError).error ?? '', /Pembayaran belum terkonfirmasi/i);
});

test('simpan satu-kali: tandai lunas dan mulai produksi dalam satu request tetap sah', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Satu Kali',
      wa: '081234567895',
      brief: 'Pesanan uji bayar+status sekaligus.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Pola UI simpan: paid+status dikirim bersamaan. Gate harus pakai nilai efektif body.
  const result = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved', status: 'dikerjakan' }),
  });
  assert.equal(result.status, 200);
  const body = result.body as { order: { status: string; paid: boolean } };
  assert.equal(body.order.status, 'dikerjakan');
  assert.equal(body.order.paid, true);
});

test('gerbang pembayaran bulk memblokir produksi tanpa bayar dan menerima bayar+satu-kali', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Bulk Bayar',
      wa: '081234567896',
      brief: 'Pesanan uji gate pembayaran bulk.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Bulk ke dikerjakan tanpa bayar -> ditolak.
  const blocked = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes: [order.code], status: 'dikerjakan' }),
  });
  assert.equal(blocked.status, 409);
  assert.match((blocked.body as ApiError).error ?? '', /pembayaran belum terkonfirmasi/i);

  // Bulk bayar+lunas+dikerjakan satu-kali -> diterima (pola efektif body).
  const ok = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes: [order.code], status: 'dikerjakan', paid: true }),
  });
  assert.equal(ok.status, 200);
  assert.equal((ok.body as { updated: number }).updated, 1);
});

test('gerbang pembayaran menerima order lunas legacy (paid=true, payment_status paid)', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Legacy Paid',
      wa: '081234567899',
      brief: 'Pesanan uji kompatibilitas payment_status paid.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Simulasikan row lama/DB yang menyimpan payment_status='paid' (bukan 'approved').
  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'paid' }),
  });
  assert.equal(markPaid.status, 200);

  const allowWork = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(allowWork.status, 200);
  assert.equal((allowWork.body as { order: { status: string } }).order.status, 'dikerjakan');
});

test('forceStatus boleh melewati transisi status tidak valid (escape hatch), tapi status tetap tercatat', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Force Transisi',
      wa: '081234567898',
      brief: 'Pesanan uji escape hatch transisi status.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string; status: string } };
  assert.equal(order.status, 'menunggu');

  // menunggu -> revisi tidak valid menurut transisi normal.
  const blocked = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'revisi' }),
  });
  assert.equal(blocked.status, 400);
  assert.match(String((blocked.body as { error?: string }).error ?? ''), /Transisi .* tidak valid/);

  // forceStatus adalah escape hatch transisi (bukan bypass pembayaran).
  const forced = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'revisi', forceStatus: true }),
  });
  assert.equal(forced.status, 200);
  assert.equal((forced.body as { order: { status: string } }).order.status, 'revisi');
});

test('forceStatus tetap tidak melewati gate pembayaran untuk target dikerjakan', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Force Bayar',
      wa: '081234567897',
      brief: 'Pesanan uji forceStatus tetap kena gate bayar.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Transisi langsung menunggu->dikerjakan memang butuh force, tapi pembayaran tetap wajib.
  const forced = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan', forceStatus: true }),
  });
  assert.equal(forced.status, 409);
  assert.match(String((forced.body as { error?: string }).error ?? ''), /Pembayaran belum terkonfirmasi/);
});

test('bulk order menolak lebih dari 100 kode (batas aman)', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const codes = Array.from({ length: 101 }, (_, i) => `INT-000000${String(i).padStart(3, '0')}`);
  const res = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes, paid: true }),
  });
  assert.equal(res.status, 400);
  assert.match(String((res.body as { error?: string }).error ?? ''), /Maksimal 100/);
});

test('bulk selesai menolak order yang workflow desainnya belum siap', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Bulk Workflow',
      wa: '081234567896',
      brief: 'Pesanan uji bulk workflow gate.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Tandai lunas dulu agar gate pembayaran lolos, lalu bulk ke selesai.
  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);

  const bulk = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes: [order.code], status: 'selesai' }),
  });
  assert.equal(bulk.status, 409);
  const msg = String((bulk.body as { error?: string }).error ?? '');
  assert.match(msg, new RegExp(order.code));
  assert.match(msg, /Desain|Workflow|Verifikasi|lapangan/);
});

test('riwayat tahap SPK dicatat server di kedua endpoint dan tidak bisa dipalsukan klien', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token, actor } = login.body as { token: string; actor: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Riwayat SPK',
      wa: '081234567895',
      brief: 'Pesanan uji riwayat tahap SPK.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as {
    order: { code: string; workflow: { history?: unknown[] } };
  };
  assert.deepEqual(order.workflow.history ?? [], []);

  type HistoryOrder = {
    order: {
      id: number;
      code: string;
      workflow: {
        design_stage: string;
        designer: string;
        history: Array<{
          at: string;
          actor: string;
          from: string | null;
          to: string;
          note: string;
        }>;
      };
    };
  };

  // Endpoint desain (WorkflowPanel): brief -> desain, dengan upaya memalsukan riwayat.
  const keDesain = await call(`/api/admin/orders/${order.code}/design`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      workflow: {
        design_stage: 'desain',
        designer: 'Dinda',
        design_note: 'Konsep awal',
        history: [
          {
            at: '2020-01-01T00:00:00.000Z',
            actor: 'Palsu',
            from: 'brief',
            to: 'siap',
            note: 'Palsu',
          },
        ],
      },
    }),
  });
  assert.equal(keDesain.status, 200);
  const first = (keDesain.body as HistoryOrder).order.workflow.history;
  assert.equal(first.length, 1);
  assert.equal(first[0].actor, actor);
  assert.equal(first[0].from, 'brief');
  assert.equal(first[0].to, 'desain');
  assert.equal(first[0].note, 'Konsep awal');
  assert.ok(!Number.isNaN(new Date(first[0].at).getTime()));

  // Endpoint pesanan (AdminOrdersPage): desain -> verifikasi.
  const keVerifikasi = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      workflow: {
        design_stage: 'verifikasi',
        folder_url: 'https://drive.google.com/drive/folders/uji-riwayat',
      },
    }),
  });
  assert.equal(keVerifikasi.status, 200);
  const second = (keVerifikasi.body as HistoryOrder).order.workflow.history;
  assert.equal(second.length, 2);
  assert.equal(second[1].from, 'desain');
  assert.equal(second[1].to, 'verifikasi');
  assert.equal(second[1].actor, actor);

  // Patch tanpa perubahan tahap tidak menambah riwayat.
  const gantiDesainer = await call(`/api/admin/orders/${order.code}/design`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ workflow: { designer: 'Bagas' } }),
  });
  assert.equal(gantiDesainer.status, 200);
  const third = (gantiDesainer.body as HistoryOrder).order.workflow.history;
  assert.equal(third.length, 2);

  // Riwayat tersimpan di store dan ikut terbaca ulang dari dashboard.
  const dashboard = await call('/api/admin/dashboard', { headers: adminHeaders });
  assert.equal(dashboard.status, 200);
  const orders = (dashboard.body as { orders: HistoryOrder['order'][] }).orders;
  const persisted = orders.find((row) => row.code === order.code);
  assert.ok(persisted, 'order hasil uji harus ada di dashboard');
  assert.equal(persisted!.workflow.history.length, 2);
  assert.equal(persisted!.workflow.designer, 'Bagas');
  assert.equal(persisted!.workflow.history[0].to, 'desain');
  assert.equal(persisted!.workflow.history[1].to, 'verifikasi');
});

test('endpoint produksi menegakkan transisi dan gerbang pembayaran', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Produksi Gate',
      wa: '081234567881',
      brief: 'Pesanan uji gerbang endpoint produksi.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  // Sebelum fix, endpoint produksi bisa memindahkan status tanpa cek bayar/transisi.
  const blocked = await call(`/api/admin/orders/${order.code}/production`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(blocked.status, 409);
  assert.match((blocked.body as ApiError).error ?? '', /Pembayaran belum terkonfirmasi/i);

  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);

  const started = await call(`/api/admin/orders/${order.code}/production`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(started.status, 200);
  assert.equal((started.body as { order: { status: string } }).order.status, 'dikerjakan');

  const cancel = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'batal' }),
  });
  assert.equal(cancel.status, 200);

  const invalid = await call(`/api/admin/orders/${order.code}/production`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(invalid.status, 400);
  assert.match((invalid.body as ApiError).error ?? '', /Transisi .* tidak valid/);
});

test('endpoint QC menolak membuka ulang QC pesanan yang sudah selesai', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji QC Endpoint',
      wa: '081234567882',
      brief: 'Pesanan uji gerbang endpoint QC.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  const designReady = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      paid: true,
      payment_status: 'approved',
      workflow: {
        design_stage: 'siap',
        designer: 'Dinda',
        folder_url: 'https://drive.google.com/drive/folders/uji-qc-endpoint',
        preflight_note: 'File 300 DPI, bleed 3 mm',
      },
    }),
  });
  assert.equal(designReady.status, 200);

  const qcPassed = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'lolos', note: 'Sudah dicek ulang' } }),
  });
  assert.equal(qcPassed.status, 200);
  assert.equal((qcPassed.body as { order: { qc: { status: string } } }).order.qc.status, 'lolos');

  const working = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(working.status, 200);
  const finished = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai' }),
  });
  assert.equal(finished.status, 200);

  const reopen = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'rework', note: 'Coba buka ulang setelah selesai' } }),
  });
  assert.equal(reopen.status, 409);
  assert.match((reopen.body as ApiError).error ?? '', /Ubah status ke Dikerjakan/);

  const stillAllowed = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'lolos', note: 'Catatan final' } }),
  });
  assert.equal(stillAllowed.status, 200);
});

test('GET /api/admin/spk/engine memproyeksikan tahap kanonik dan membaca proof', async () => {
  const unauthorized = await call('/api/admin/spk/engine');
  assert.equal(unauthorized.status, 401);

  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Mesin SPK',
      wa: '081234567883',
      brief: 'Pesanan untuk menguji endpoint mesin SPK.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  type EngineResponse = {
    generatedAt: string;
    items: Array<{
      orderCode: string;
      spkNo: string;
      tahap: string;
      tahapLabel: string;
      progres: number;
      transisiSah: string[];
      risiko: number;
      gerbang: Array<{ kode: string; label: string; lolos: boolean; pesan: string }>;
      blocker: string[];
    }>;
    ringkasan: {
      total: number;
      terblokir: number;
      siapProduksi: number;
      perTahap: Record<string, number>;
    };
  };

  const awal = await call('/api/admin/spk/engine', { headers: adminHeaders });
  assert.equal(awal.status, 200);
  const bodyAwal = awal.body as EngineResponse;
  assert.ok(!Number.isNaN(new Date(bodyAwal.generatedAt).getTime()));
  const itemAwal = bodyAwal.items.find((item) => item.orderCode === order.code);
  assert.ok(itemAwal, 'pesanan baru harus muncul di antrean mesin SPK');
  assert.equal(itemAwal!.tahap, 'draft');
  assert.equal(itemAwal!.spkNo, `SPK-${order.code.replace(/^INT-/, '')}`);
  assert.equal(itemAwal!.progres, 5);
  assert.equal(itemAwal!.gerbang.length, 5);
  const gateAwal = (kode: string) =>
    itemAwal!.gerbang.find((entry) => entry.kode === kode)!;
  assert.equal(gateAwal('pembayaran').lolos, false);
  assert.equal(gateAwal('desain').lolos, false);
  assert.equal(gateAwal('qc').lolos, false);
  assert.ok(bodyAwal.ringkasan.perTahap.draft >= 1);
  for (let i = 1; i < bodyAwal.items.length; i += 1) {
    assert.ok(
      bodyAwal.items[i - 1].risiko >= bodyAwal.items[i].risiko,
      'antrean mesin harus terurut risiko menurun',
    );
  }

  const readyPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      paid: true,
      payment_status: 'approved',
      workflow: {
        design_stage: 'siap',
        designer: 'Dinda',
        folder_url: 'https://drive.google.com/drive/folders/uji-engine',
        preflight_note: 'CMYK 300 dpi, bleed 3 mm',
      },
    }),
  });
  assert.equal(readyPaid.status, 200);

  const afterReady = (await call('/api/admin/spk/engine', { headers: adminHeaders }))
    .body as EngineResponse;
  const itemSiap = afterReady.items.find((entry) => entry.orderCode === order.code)!;
  assert.equal(itemSiap.tahap, 'paid');
  assert.equal(itemSiap.progres, 45);
  const gateSiap = (kode: string) =>
    itemSiap.gerbang.find((entry) => entry.kode === kode)!;
  assert.equal(gateSiap('pembayaran').lolos, true);
  assert.equal(gateSiap('desain').lolos, true);
  assert.equal(gateSiap('proof').lolos, true);

  const proofRes = await call(`/api/orders/${order.code}/proofs`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      fileLink: 'https://drive.google.com/file/d/proof-engine-uji/view',
      note: 'Proof uji engine',
    }),
  });
  assert.equal(proofRes.status, 201);

  const afterProof = (await call('/api/admin/spk/engine', { headers: adminHeaders }))
    .body as EngineResponse;
  const itemProof = afterProof.items.find((entry) => entry.orderCode === order.code)!;
  const proofGate = itemProof.gerbang.find((entry) => entry.kode === 'proof')!;
  assert.equal(proofGate.lolos, false);
  assert.match(proofGate.pesan, /menunggu persetujuan pelanggan/);

  const startWork = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(startWork.status, 200);

  const afterWork = (await call('/api/admin/spk/engine', { headers: adminHeaders }))
    .body as EngineResponse;
  const itemWork = afterWork.items.find((entry) => entry.orderCode === order.code)!;
  assert.equal(itemWork.tahap, 'production');
  assert.equal(itemWork.progres, 70);
});

test('audit ORDER_STATUS_CHANGED hanya dicatat setelah transisi benar-benar tersimpan', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Audit Transisi',
      wa: '081234567884',
      brief: 'Pesanan uji audit transisi status.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  const markPaid = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ paid: true, payment_status: 'approved' }),
  });
  assert.equal(markPaid.status, 200);

  // Gagal karena workflow/QC belum siap; forceStatus hanya melewati transisi, bukan gerbang selesai.
  const failed = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'selesai', forceStatus: true }),
  });
  assert.equal(failed.status, 409);

  type AuditRow = { actor: string; action: string; target: string; detail: string };
  const dash1 = await call('/api/admin/dashboard', { headers: adminHeaders });
  const audits1 = (dash1.body as { audits: AuditRow[] }).audits;
  assert.equal(
    audits1.some((row) => row.action === 'ORDER_STATUS_CHANGED' && row.target === order.code),
    false,
    'percobaan yang ditolak tidak boleh meninggalkan audit transisi palsu',
  );

  const ok = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ status: 'dikerjakan' }),
  });
  assert.equal(ok.status, 200);

  const dash2 = await call('/api/admin/dashboard', { headers: adminHeaders });
  const audits2 = (dash2.body as { audits: AuditRow[] }).audits;
  const logged = audits2.find(
    (row) => row.action === 'ORDER_STATUS_CHANGED' && row.target === order.code,
  );
  assert.ok(logged, 'transisi yang tersimpan wajib tercatat di audit');
  assert.match(logged!.detail, /menunggu -> dikerjakan/);
});

test('aksi massal selesai menolak proof yang belum disetujui', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Bulk Proof',
      wa: '081234567885',
      brief: 'Pesanan uji gerbang proof aksi massal.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  const ready = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      paid: true,
      payment_status: 'approved',
      workflow: {
        design_stage: 'siap',
        designer: 'Dinda',
        folder_url: 'https://drive.google.com/drive/folders/uji-bulk-proof',
        preflight_note: 'File siap',
      },
    }),
  });
  assert.equal(ready.status, 200);

  const proofRes = await call(`/api/orders/${order.code}/proofs`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      fileLink: 'https://drive.google.com/file/d/proof-bulk-uji/view',
      note: 'Proof menunggu',
    }),
  });
  assert.equal(proofRes.status, 201);

  const bulk = await call('/api/admin/orders/bulk', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ codes: [order.code], status: 'selesai' }),
  });
  assert.equal(bulk.status, 409);
  const msg = String((bulk.body as ApiError).error ?? '');
  assert.match(msg, new RegExp(order.code));
  assert.match(msg, /menunggu persetujuan pelanggan/);
});

test('QC gagal membuat tugas rework yang bisa ditelusuri dan tahan kiriman klien', async () => {
  const login = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'qc-integration-password' }),
  });
  assert.equal(login.status, 200);
  const { token } = login.body as { token: string };
  const adminHeaders = { authorization: `Bearer ${token}` };

  const created = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      serviceId: 'logo',
      name: 'Uji Tugas Rework',
      wa: '081234567886',
      brief: 'Pesanan uji tugas rework QC.',
      designAck: true,
    }),
  });
  assert.equal(created.status, 201);
  const { order } = created.body as { order: { code: string } };

  type Tugas = {
    id: string;
    orderCode: string;
    alasan: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    riwayat: Array<{ at: string; status: string; note?: string }>;
  };
  type QcResponse = {
    order: { qc: { status: string; rework_count: number; rework_tasks?: Tugas[] } };
  };

  const forged = {
    id: 'palsu',
    orderCode: 'PALSU',
    alasan: 'tugas palsu',
    status: 'done',
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
    riwayat: [],
  };

  // Endpoint umum: rework pertama membuat tugas dengan kode pesanan asli.
  const rework1 = await call(`/api/admin/orders/${order.code}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      qc: {
        status: 'rework',
        note: 'Warna aksen bergeser dari brief',
        rework_tasks: [forged],
      },
    }),
  });
  assert.equal(rework1.status, 200);
  const qc1 = (rework1.body as QcResponse).order.qc;
  assert.equal(qc1.status, 'rework');
  assert.equal(qc1.rework_count, 1);
  assert.equal(qc1.rework_tasks?.length, 1);
  const tugas1 = qc1.rework_tasks![0];
  assert.equal(tugas1.orderCode, order.code);
  assert.equal(tugas1.alasan, 'Warna aksen bergeser dari brief');
  assert.equal(tugas1.status, 'open');
  assert.notEqual(tugas1.id, 'palsu');
  assert.equal(tugas1.riwayat.length, 1);

  // Menyimpan ulang rework tidak menggandakan tugas dan tidak mengganti alasan asli.
  const repeat = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { note: 'Masih bergeser setelah dicek ulang' } }),
  });
  assert.equal(repeat.status, 200);
  const qcRepeat = (repeat.body as QcResponse).order.qc;
  assert.equal(qcRepeat.rework_count, 1);
  assert.equal(qcRepeat.rework_tasks?.length, 1);
  assert.equal(qcRepeat.rework_tasks?.[0].alasan, 'Warna aksen bergeser dari brief');

  // QC lolos menutup tugas terbuka dengan riwayat.
  const lolos1 = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'lolos', note: 'Sudah diperbaiki dan dicek ulang' } }),
  });
  assert.equal(lolos1.status, 200);
  const qcLolos1 = (lolos1.body as QcResponse).order.qc;
  assert.equal(qcLolos1.status, 'lolos');
  assert.equal(qcLolos1.rework_tasks?.length, 1);
  assert.equal(qcLolos1.rework_tasks?.[0].id, tugas1.id);
  assert.equal(qcLolos1.rework_tasks?.[0].status, 'done');
  assert.equal(qcLolos1.rework_tasks?.[0].riwayat.length, 2);
  assert.equal(qcLolos1.rework_tasks?.[0].riwayat.at(-1)?.status, 'done');
  assert.equal(qcLolos1.rework_tasks?.[0].riwayat.at(-1)?.note, 'QC lolos');

  // Siklus rework kedua lewat endpoint khusus QC membuat tugas baru, bukan menimpa yang lama.
  const rework2 = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      qc: { status: 'rework', note: 'Potongan tepi kasar', rework_tasks: [forged] },
    }),
  });
  assert.equal(rework2.status, 200);
  const qc2 = (rework2.body as QcResponse).order.qc;
  assert.equal(qc2.rework_count, 2);
  assert.equal(qc2.rework_tasks?.length, 2);
  assert.equal(qc2.rework_tasks?.[0].status, 'done');
  assert.equal(qc2.rework_tasks?.[1].status, 'open');
  assert.equal(qc2.rework_tasks?.[1].orderCode, order.code);
  assert.equal(qc2.rework_tasks?.[1].alasan, 'Potongan tepi kasar');
  assert.notEqual(qc2.rework_tasks?.[1].id, forged.id);

  const lolos2 = await call(`/api/admin/orders/${order.code}/qc`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ qc: { status: 'lolos', note: 'Tepi sudah dirapikan' } }),
  });
  assert.equal(lolos2.status, 200);
  const qcLolos2 = (lolos2.body as QcResponse).order.qc;
  assert.equal(qcLolos2.rework_tasks?.length, 2);
  assert.equal(qcLolos2.rework_tasks?.[0].status, 'done');
  assert.equal(qcLolos2.rework_tasks?.[1].status, 'done');

  // Dashboard membaca ulang dari penyimpanan dan mempertahankan tugas yang sama.
  const dashboard = await call('/api/admin/dashboard', { headers: adminHeaders });
  assert.equal(dashboard.status, 200);
  const dash = dashboard.body as {
    orders: Array<{ code: string; qc: { rework_tasks?: Tugas[] } }>;
    audits: Array<{ action: string; target: string; detail: string }>;
  };
  const tersimpan = dash.orders.find((entry) => entry.code === order.code);
  assert.equal(tersimpan?.qc.rework_tasks?.length, 2);
  assert.equal(tersimpan?.qc.rework_tasks?.[0].status, 'done');
  assert.equal(tersimpan?.qc.rework_tasks?.[1].status, 'done');
  assert.equal(tersimpan?.qc.rework_tasks?.[1].orderCode, order.code);
  assert.ok(
    dash.audits.some(
      (row) =>
        row.action === 'ORDER_QC_UPDATED' &&
        row.target === order.code &&
        /tugas_rework=2/.test(row.detail),
    ),
    'audit QC harus mencatat jumlah tugas rework',
  );
});
