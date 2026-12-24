import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-acc-spk-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-secret-panjang-untuk-uji-32-karakter';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('../app');
const { signAdminToken } = await import('../lib/middleware');
const { storeRepo } = await import('../store');

const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const body = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, body, headers: res.headers };
}

test('Gerbang ACC bertoken, kuota revisi, penguncian file, dan PDF SPK', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'RahasiaAwal123' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const created = await api('/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      serviceId: 'spanduk-flexi',
      name: 'Warung Singkawang',
      wa: '081234567891',
      brief: 'Spanduk menu makan siang ukuran 300x100.',
      widthCm: 300,
      heightCm: 100,
      selected: { bahan: ['korea440'] },
    }),
  });
  assert.equal(created.status, 201);
  const code = String(created.body.order.code);

  // Terbitkan proof v1 dengan kuota revisi = 1.
  const pub1 = await api(`/api/orders/${code}/proofs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      fileLink: 'https://drive.google.com/file/d/mockup-v1/view',
      note: 'Mohon cek harga dan nama menu.',
      revisionQuota: 1,
    }),
  });
  assert.equal(pub1.status, 201);
  const token1 = String(pub1.body.proof.approval_token ?? '');
  assert.match(token1, /^[0-9a-f]{32}$/);
  assert.equal(pub1.body.approvalUrl, `/acc/${token1}`);

  // GET /api/acc/:token: bebas PII (tanpa wa).
  const view1 = await api(`/api/acc/${token1}`);
  assert.equal(view1.status, 200);
  assert.equal(view1.headers.get('cache-control'), 'no-store');
  assert.equal(view1.body.approval.order_code, code);
  assert.equal(view1.body.approval.revision_quota, 1);
  assert.equal(view1.body.approval.revision_used, 0);
  assert.equal(view1.body.approval.wa, undefined);

  // Revisi pertama berhasil (kuota 1/1).
  const rev1 = await api(`/api/acc/${token1}/decision`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'revisi', feedback: 'Ganti warna harga jadi kuning.' }),
  });
  assert.equal(rev1.status, 200);
  assert.equal(rev1.body.approval.status, 'revisi');
  assert.equal(rev1.body.approval.revision_used, 1);
  assert.equal(rev1.body.approval.revision_remaining, 0);

  // Proof v1 tidak bisa diputuskan dua kali.
  const doubleDecision = await api(`/api/acc/${token1}/decision`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approve' }),
  });
  assert.equal(doubleDecision.status, 409);

  // Proof v2 dengan kuota tetap 1 -> revisi kedua harus ditolak 409.
  const pub2 = await api(`/api/orders/${code}/proofs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      fileLink: 'https://drive.google.com/file/d/mockup-v2/view',
      note: 'Sudah ganti warna harga.',
      revisionQuota: 1,
    }),
  });
  assert.equal(pub2.status, 201);
  const token2 = String(pub2.body.proof.approval_token ?? '');

  const rev2Blocked = await api(`/api/acc/${token2}/decision`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'revisi', feedback: 'Mau ubah lagi sedikit.' }),
  });
  assert.equal(rev2Blocked.status, 409);
  assert.match(rev2Blocked.body.error, /kuota revisi/i);

  // Pelanggan klik Setuju Cetak -> file terkunci & design_stage berpindah ke 'siap'.
  const approved = await api(`/api/acc/${token2}/decision`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approve' }),
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.approval.status, 'disetujui');
  assert.equal(approved.body.approval.locked_file_url, 'https://drive.google.com/file/d/mockup-v2/view');
  assert.ok(approved.body.approval.approved_at);

  const updatedOrder = await storeRepo.getOrderByCode(code);
  assert.equal(updatedOrder?.workflow.design_stage, 'siap');

  // SPK PDF generator: tolak tanpa token, tolak FIELD_TEAM, valid %PDF untuk OWNER.
  const noAuthPdf = await fetch(`${baseUrl}/api/admin/orders/${code}/spk.pdf`);
  assert.equal(noAuthPdf.status, 401);

  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['FIELD_TEAM'];
    const fieldPdf = await fetch(`${baseUrl}/api/admin/orders/${code}/spk.pdf`, {
      headers: { authorization: `Bearer ${signAdminToken('kurir1')}` },
    });
    assert.equal(fieldPdf.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  const pdfRes = await fetch(`${baseUrl}/api/admin/orders/${code}/spk.pdf`, {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
  const bytes = Buffer.from(await pdfRes.arrayBuffer());
  assert.ok(bytes.length > 500);
  assert.equal(bytes.subarray(0, 5).toString('utf8'), '%PDF-');
});
