import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';

process.env.ADMIN_SECRET = process.env.ADMIN_SECRET || 'test-secret-panjang-untuk-uji-32-karakter';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';

const { checkAdminPermission, signAdminToken } = await import('./middleware');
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
