/**
 * Verifikasi perbaikan P0 pada Next.js App Router API Route Handlers:
 * - PATCH /api/admin/orders/[code] menegakkan blokirPenyelesaianSpk (proof/desain/QC)
 * - GET   /api/admin/orders/[code] membatasi FIELD_TEAM hanya untuk tugas lapangan
 * - POST  /api/admin/orders/bulk menegakkan canTransition, pembayaran, dan penyelesaian SPK
 * - PATCH /api/admin/orders/[code]/workflow mewajibkan design:final_check & sanitizeWorkflowPatch
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-next-gates-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-next-gates-secret-32-karakter!!';
delete process.env.ADMIN_PASSWORD;

const { storeRepo } = await import('./store');
const { signAdminToken } = await import('./lib/middleware');
const orderRoute = await import('../app/api/admin/orders/[code]/route');
const bulkRoute = await import('../app/api/admin/orders/bulk/route');
const workflowRoute = await import('../app/api/admin/orders/[code]/workflow/route');

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

async function makeOrder() {
  const services = await storeRepo.getServices(true);
  const service = services[0];
  return storeRepo.createOrder({
    service,
    name: 'Uji Next Gate',
    wa: '6281200001122',
    brief: 'Order uji keamanan route Next.js',
    fileLink: '',
    qty: 1,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: 100000,
    discountAmount: 0,
    promoCode: '',
    total: 100000,
    deadlineAt: null,
    snapshot: null,
  });
}

test('Next.js PATCH /api/admin/orders/[code] menolak selesai bila desain/proof belum lolos', async () => {
  const order = await makeOrder();
  await storeRepo.updateOrder(order.code, {
    paid: true,
    payment_status: 'approved',
    status: 'dikerjakan',
  });

  const ownerToken = signAdminToken('admin');
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['OWNER'];

    const resDesignBlocked = await orderRoute.PATCH(
      new Request(`http://localhost/api/admin/orders/${order.code}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'selesai' }),
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(resDesignBlocked.status, 409);

    // Proof menunggu juga harus memblokir selesai walau desain siap.
    await storeRepo.updateOrder(order.code, {
      workflow: {
        ...order.workflow,
        designer: 'D1',
        folder_url: 'https://drive.google.com/drive/folders/test',
        design_stage: 'siap',
        verified_at: new Date().toISOString(),
        verified_by: 'admin',
      },
      qc: { ...order.qc, status: 'lolos' },
    });
    await storeRepo.createOrderProof({
      orderCode: order.code,
      fileLink: 'https://example.com/proof.png',
      note: 'Proof v1',
    });

    const resProofBlocked = await orderRoute.PATCH(
      new Request(`http://localhost/api/admin/orders/${order.code}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: 'selesai' }),
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(resProofBlocked.status, 409);
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }
});

test('Next.js GET /api/admin/orders/[code] membatasi FIELD_TEAM ke pesanan lapangan', async () => {
  const order = await makeOrder();
  const fieldToken = signAdminToken('kurir');
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['FIELD_TEAM'];
    const denied = await orderRoute.GET(
      new Request(`http://localhost/api/admin/orders/${order.code}`, {
        headers: { authorization: `Bearer ${fieldToken}` },
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(denied.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }
});

test('Next.js POST /api/admin/orders/bulk memblokir transisi tanpa pembayaran & penyelesaian SPK', async () => {
  const order = await makeOrder();
  const token = signAdminToken('admin');
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['OWNER'];
    const res = await bulkRoute.POST(
      new Request('http://localhost/api/admin/orders/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ codes: [order.code], action: 'set_status', status: 'dikerjakan' }),
      }),
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as { updated: number; failed: string[]; errors: Record<string, string> };
    assert.equal(json.updated, 0);
    assert.deepEqual(json.failed, [order.code]);
    assert.ok(json.errors[order.code]);
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }
});

test('Next.js PATCH /api/admin/orders/[code]/workflow menolak PRODUCTION/ADMIN dan memvalidasi siap', async () => {
  const order = await makeOrder();
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodDenied = await workflowRoute.PATCH(
      new Request(`http://localhost/api/admin/orders/${order.code}/workflow`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${signAdminToken('prod')}` },
        body: JSON.stringify({ design_stage: 'siap' }),
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(prodDenied.status, 403);

    (storeRepo as any).getAdminRoles = async () => ['DESIGNER'];
    const incompleteReady = await workflowRoute.PATCH(
      new Request(`http://localhost/api/admin/orders/${order.code}/workflow`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${signAdminToken('des1')}` },
        body: JSON.stringify({ design_stage: 'siap' }),
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(incompleteReady.status, 400);

    const validReady = await workflowRoute.PATCH(
      new Request(`http://localhost/api/admin/orders/${order.code}/workflow`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${signAdminToken('des1')}` },
        body: JSON.stringify({
          design_stage: 'siap',
          designer: 'DES01',
          folder_url: 'https://drive.google.com/drive/folders/abc',
        }),
      }),
      { params: Promise.resolve({ code: order.code }) },
    );
    assert.equal(validReady.status, 200);
    const json = (await validReady.json()) as { order: { workflow: { history: unknown[]; verified_by: string } } };
    assert.equal(json.order.workflow.verified_by, 'des1');
    assert.ok(json.order.workflow.history.length >= 1);
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }
});
