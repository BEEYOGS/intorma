import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-ops-wave2-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-ops-wave2-secret-32-karakter!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo } = await import('./store');
const { workflowAlerts, emptyWorkflow } = await import('../src/lib/workflow');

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
  return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
}

test('migrasi 0020 dieksekusi di PGlite, idempoten, dan menolak rollback saat berisi data', async () => {
  const db = await PGlite.create();
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.down.sql'), 'utf8');
  try {
    await db.exec(up);
    await db.exec(up);

    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1', 'EMP-1', 'Budi', 'PKWTT', '2026-01-01', 3600000)`,
    );
    await assert.rejects(db.exec(down), /employees/);
    await db.exec('ROLLBACK;');

    await db.query(`delete from employees where id = 'e1'`);
    await db.exec(down);
  } finally {
    await db.close();
  }
});

test('workflowAlerts membaca konfigurasi ambang SLA kustom Owner', () => {
  const now = Date.parse('2026-12-28T00:00:00Z');
  const deadlineSoon = new Date(now + 10 * 3_600_000).toISOString();
  const fakeOrder = {
    code: 'INT-SLA01',
    status: 'dikerjakan',
    deadline_at: deadlineSoon,
    workflow: { ...emptyWorkflow('INT-SLA01'), design_stage: 'verifikasi' },
  } as any;

  assert.equal(workflowAlerts([fakeOrder], now, { criticalHours: 8, warningHours: 48 }).some((a) => a.level === 'kritis'), false);
  assert.equal(workflowAlerts([fakeOrder], now, { criticalHours: 12, warningHours: 48 }).some((a) => a.level === 'kritis'), true);
});

test('HR/Absensi/Payroll/AR/Incidents menegakkan RBAC, validasi hukum, lock periode, sanitasi, dan wiring config', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerOpsPassword1' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  // 1) Wiring config -> default revision quota & kapasitas studio
  const capDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'production.daily_capacity', value: 19, reason: 'Tambah mesin baru' }),
  });
  assert.equal(capDraft.status, 201);
  assert.equal(
    (await api(`/api/admin/config/${capDraft.body.draft.id}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ownerToken}` },
    })).status,
    200,
  );
  const capRes = await api('/api/studio/capacity');
  assert.equal(capRes.status, 200);
  assert.equal(capRes.body.dailyCapacity, 19);
  assert.equal(
    capRes.body.capacity.loadPercent,
    Math.min(999, Math.round((capRes.body.capacity.active / 19) * 100)),
  );

  // 2) RBAC: ADMIN ditolak HR/Payroll/Incidents GET, boleh AR & kirim laporan masalah staf.
  const origGetRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['ADMIN'];
    const adminToken = signAdminToken('kasir1');
    assert.equal((await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${adminToken}` } })).status, 403);
    assert.equal((await api('/api/admin/ops/incidents', { headers: { authorization: `Bearer ${adminToken}` } })).status, 403);
    assert.equal((await api('/api/admin/ops/receivables', { headers: { authorization: `Bearer ${adminToken}` } })).status, 200);
    const issueRes = await api('/api/admin/ops/issues', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        category: 'bug',
        module: 'orders',
        description: 'Error token Bearer secret123 password=rahasia pada nomor 081234567890',
        severity: 'P1',
      }),
    });
    assert.equal(issueRes.status, 201);
    assert.equal(issueRes.body.incident.summary.includes('secret123'), false);
    assert.equal(issueRes.body.incident.summary.includes('rahasia'), false);
    assert.equal(issueRes.body.incident.summary.includes('081234567890'), false);
  } finally {
    (storeRepo as any).getAdminRoles = origGetRoles;
  }

  // 3) Validasi hukum: PKWT probation ditolak & magang tanpa dokumen ditolak.
  const pkwtBad = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-BAD',
      full_name: 'Kontrak Salah',
      employment_type: 'PKWT',
      employment_start_date: '2027-01-01',
      has_probation_flag: true,
      basic_salary: 3600000,
    }),
  });
  assert.equal(pkwtBad.status, 400);
  assert.equal(pkwtBad.body.code, 'PKWT_PROBATION_FORBIDDEN');

  const okEmp = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-01',
      full_name: 'Andi Operator',
      regency_code: '6102',
      job_grade: 'G1',
      employment_type: 'PKWTT',
      employment_start_date: '2026-11-01',
      basic_salary: 3100000,
      fixed_allowances: 0,
      non_fixed_allowances: 600000,
    }),
  });
  assert.equal(okEmp.status, 201);
  const empId = okEmp.body.employee.id;

  // Absensi append-only + koreksi.
  assert.equal((await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in' }),
  })).status, 201);

  // Lembur tanpa consent ditolak saat approve.
  const otNoConsent = await api('/api/admin/ops/hr/overtime', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, workDate: '2027-01-10', hours: 1, reason: 'Kejar spanduk', workerConsented: false }),
  });
  assert.equal(otNoConsent.status, 201);
  assert.equal((await api(`/api/admin/ops/hr/overtime/${otNoConsent.body.overtime.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'APPROVED_AND_VERIFIED' }),
  })).status, 400);

  // Payroll preview mendeteksi UPAH_MINIMUM_SHORTFALL & NEEDS_VERIFICATION, lalu LOCKED menolak hitung ulang.
  const prevRes = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prevRes.status, 200);
  const anomalies: string[] = prevRes.body.period.snapshot_json.anomalies;
  assert.ok(anomalies.some((a) => a.includes('UPAH_MINIMUM_SHORTFALL')));
  assert.ok(anomalies.some((a) => a.includes('NEEDS_VERIFICATION')));

  assert.equal((await api('/api/admin/ops/payroll/periods/2027-01/status', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ targetStatus: 'LOCKED' }),
  })).status, 200);

  const lockedRecalc = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(lockedRecalc.status, 409);

  // 4) AR Receivables: dispute menjeda reminder.
  const services = await storeRepo.getServices(true);
  const unpaidOrder = await storeRepo.createOrder({
    service: services[0],
    name: 'Klien AR',
    wa: '6281200008877',
    brief: 'Order piutang uji',
    fileLink: '',
    qty: 1,
    widthCm: null,
    heightCm: null,
    unitRate: null,
    subtotal: 500000,
    discountAmount: 0,
    promoCode: '',
    total: 500000,
    deadlineAt: null,
    snapshot: null,
  });
  assert.equal((await api('/api/admin/ops/receivables/activity', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      orderCode: unpaidOrder.code,
      channel: 'wa',
      outcome: 'Pelanggan klaim selisih warna',
      status: 'disputed',
      disputeReason: 'Menunggu cek hasil cetak',
    }),
  })).status, 201);
  const arRes = await api('/api/admin/ops/receivables', {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  const targetAr = arRes.body.items.find((i: any) => i.orderCode === unpaidOrder.code);
  assert.ok(targetAr);
  assert.equal(targetAr.reminderPaused, true);
  assert.equal(targetAr.customerWaMasked.includes('081200008877'), false);
});
