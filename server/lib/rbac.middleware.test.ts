import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';

process.env.ADMIN_SECRET = process.env.ADMIN_SECRET || 'test-secret-panjang-untuk-uji-32-karakter';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { checkAdminAnyPermission, checkAdminPermission, signAdminToken } = await import('./middleware');
const { storeRepo } = await import('../store');

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: null as any,
    status(code: number) { this.statusCode = code; return this; },
    json(payload: unknown) { this.body = payload; return this; },
  };
  return res as Response & { statusCode: number; body: any };
}

function mockReq(token?: string): Request {
  return {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  } as unknown as Request;
}

test('checkAdminPermission menolak request tanpa token', async () => {
  const res = mockRes();
  const auth = await checkAdminPermission(mockReq(), res, 'settings:manage');
  assert.equal(auth, null);
  assert.equal(res.statusCode, 401);
});

test('checkAdminPermission menolak role tanpa permission', async () => {
  const original = (storeRepo as any).getAdminRoles;
  (storeRepo as any).getAdminRoles = async () => ['DESIGNER'];
  try {
    const token = signAdminToken('designer@intorma');
    const res = mockRes();
    const auth = await checkAdminPermission(mockReq(token), res, 'settings:manage');
    assert.equal(auth, null);
    assert.equal(res.statusCode, 403);
    assert.match(String(res.body?.error || ''), /Akses ditolak/);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});

test('checkAdminPermission mengizinkan OWNER untuk settings:manage', async () => {
  const original = (storeRepo as any).getAdminRoles;
  (storeRepo as any).getAdminRoles = async () => ['OWNER'];
  try {
    const token = signAdminToken('owner@intorma');
    const res = mockRes();
    const auth = await checkAdminPermission(mockReq(token), res, 'settings:manage');
    assert.ok(auth);
    assert.equal(auth?.actor, 'owner@intorma');
    assert.deepEqual(auth?.roles, ['OWNER']);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});

test('checkAdminPermission mengizinkan ADMIN untuk payment:confirm tapi bukan users:manage', async () => {
  const original = (storeRepo as any).getAdminRoles;
  (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
  try {
    const token = signAdminToken('admin@intorma');
    const okRes = mockRes();
    const ok = await checkAdminPermission(mockReq(token), okRes, 'payment:confirm');
    assert.ok(ok);

    const noRes = mockRes();
    const no = await checkAdminPermission(mockReq(token), noRes, 'users:manage');
    assert.equal(no, null);
    assert.equal(noRes.statusCode, 403);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});

test('checkAdminPermission mengizinkan INVENTORY_QC untuk inventory:manage tapi bukan order:review', async () => {
  const original = (storeRepo as any).getAdminRoles;
  (storeRepo as any).getAdminRoles = async () => ['INVENTORY_QC'];
  try {
    const token = signAdminToken('qc@intorma');
    const okRes = mockRes();
    const ok = await checkAdminPermission(mockReq(token), okRes, 'inventory:manage');
    assert.ok(ok);

    const noRes = mockRes();
    const no = await checkAdminPermission(mockReq(token), noRes, 'order:review');
    assert.equal(no, null);
    assert.equal(noRes.statusCode, 403);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});

test('checkAdminPermission fail-closed saat getAdminRoles gagal atau kosong', async () => {
  const original = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => {
      throw new Error('DB outage');
    };
    const token = signAdminToken('mystery@intorma');
    const errRes = mockRes();
    const errAuth = await checkAdminPermission(mockReq(token), errRes, 'dashboard:own');
    assert.equal(errAuth, null);
    assert.equal(errRes.statusCode, 403);

    (storeRepo as any).getAdminRoles = async () => [];
    const emptyRes = mockRes();
    const emptyAuth = await checkAdminPermission(mockReq(token), emptyRes, 'dashboard:own');
    assert.equal(emptyAuth, null);
    assert.equal(emptyRes.statusCode, 403);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});

test('checkAdminPermission membatasi FIELD_TEAM hanya ke izin lapangan', async () => {
  const original = (storeRepo as any).getAdminRoles;
  (storeRepo as any).getAdminRoles = async () => ['FIELD_TEAM'];
  try {
    const token = signAdminToken('field@intorma');
    const okRes = mockRes();
    const ok = await checkAdminPermission(mockReq(token), okRes, 'field:update');
    assert.ok(ok);

    const anyDeniedRes = mockRes();
    const anyDenied = await checkAdminAnyPermission(mockReq(token), anyDeniedRes, ['inventory:manage', 'production:view_queue']);
    assert.equal(anyDenied, null);
    assert.equal(anyDeniedRes.statusCode, 403);

    const payRes = mockRes();
    const payDenied = await checkAdminPermission(mockReq(token), payRes, 'payment:confirm');
    assert.equal(payDenied, null);
    assert.equal(payRes.statusCode, 403);
  } finally {
    (storeRepo as any).getAdminRoles = original;
  }
});
