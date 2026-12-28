/**
 * Uji alur persetujuan cuti + saldo cuti tahunan (migrasi 0025):
 * - Keputusan cuti hanya oleh `hr:manage`; keputusan kedua ditolak 409.
 * - Cuti tahunan yang disetujui dibatasi saldo (jatah + carryover) per tahun;
 *   cuti non-tahunan tidak memakai saldo tahunan.
 * - Saldo khusus karyawan/tahun mengalahkan nilai bawaan `hr.annual_leave_days`.
 * - Jalur SQL diuji nyata dengan PGlite (migrasi, transaksi, kunci baris).
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-leave-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-leave-secret-key-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
const { storeRepo, setStoreSqlForTests } = await import('./store');
const { opsRepo } = await import('./lib/ops-store');
import type { PgCompatSql } from './store';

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

function pgliteAdapter(db: PGlite): PgCompatSql {
  const query = async (text: string, params: unknown[] = []) => {
    const result = await db.query(text, params as unknown[]);
    return result.rows as Record<string, unknown>[];
  };
  return {
    query,
    transaction: async <T>(work: (tx: { query: (text: string, params?: unknown[]) => Promise<unknown[]> }) => Promise<T>) => {
      await db.exec('begin');
      try {
        const value = await work({ query });
        await db.exec('commit');
        return value;
      } catch (error) {
        await db.exec('rollback');
        throw error;
      }
    },
  };
}

test('migrasi 0025 idempoten, menegakkan check saldo, dan menolak rollback saat ada keputusan/saldo', async () => {
  const db = await PGlite.create();
  const m20 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0025-leave-approval-balance.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0025-leave-approval-balance.down.sql'), 'utf8');
  try {
    await db.exec(m20);
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1','EMP-LV','Rani','PKWTT','2026-01-01',3600000)`,
    );
    await db.query(
      `insert into leave_requests (id, employee_id, leave_type, start_date, end_date, days, requested_by)
       values ('lv1','e1','annual','2026-06-01','2026-06-02',2,'owner')`,
    );
    const noteCol = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'leave_requests' and column_name = 'decision_note'",
    );
    assert.equal(noteCol.rows.length, 1, 'kolom decision_note harus ditambahkan');

    await assert.rejects(
      db.query(
        `insert into leave_balances (id, employee_id, year, entitlement_days, updated_by)
         values ('b-bad','e1',1999,10,'owner')`,
      ),
      /check constraint|violates/i,
    );
    await db.query(
      `insert into leave_balances (id, employee_id, year, entitlement_days, carryover_days, updated_by)
       values ('b1','e1',2026,10,2,'owner')`,
    );
    await assert.rejects(db.exec(down), /Rollback 0025 ditolak/);
    await db.exec('ROLLBACK;');

    await db.query(`delete from leave_balances where id = 'b1'`);
    await db.exec(down);
    const gone = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='leave_balances'",
    );
    assert.equal(gone.rows[0].n, 0, 'rollback menghapus tabel saldo cuti');
  } finally {
    await db.close();
  }
});

test('API: keputusan cuti, saldo tahunan, penolakan kuota, validasi & hak akses', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerLeaveApprovalPassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);
  const auth = { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` };
  const year = new Date().getFullYear();

  const emp = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employee_code: 'EMP-CUTI',
      full_name: 'Rani Cuti',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp.status, 201);
  const empId = String(emp.body.employee.id);

  // Validasi & karyawan hantu
  const ghost = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: 'emp-hantu',
      leaveType: 'annual',
      startDate: `${year}-06-01`,
      endDate: `${year}-06-01`,
      days: 1,
    }),
  });
  assert.equal(ghost.status, 404);
  const reversed = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: empId,
      leaveType: 'annual',
      startDate: `${year}-06-05`,
      endDate: `${year}-06-01`,
      days: 1,
    }),
  });
  assert.equal(reversed.status, 400);
  const invalidCalendar = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: empId,
      leaveType: 'annual',
      startDate: `${year}-02-31`,
      endDate: `${year}-02-31`,
      days: 1,
    }),
  });
  assert.equal(invalidCalendar.status, 400);

  const created = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: empId,
      leaveType: 'annual',
      startDate: `${year}-06-01`,
      endDate: `${year}-06-05`,
      days: 5,
      reason: 'Cuti keluarga',
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.leave.status, 'pending');
  assert.equal(created.body.leave.decision_note, '');
  const leaveId = String(created.body.leave.id);

  // Role PRODUCTION tidak boleh memutuskan/mengatur saldo
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('rani-prod');
    const forbiddenDecision = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(leaveId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(forbiddenDecision.status, 403);
    const forbiddenBalance = await api('/api/admin/ops/hr/leave/balances', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ employeeId: empId, year, entitlementDays: 20 }),
    });
    assert.equal(forbiddenBalance.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  const badDecision = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(leaveId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'MAYBE' }),
  });
  assert.equal(badDecision.status, 400);
  const notFound = await api('/api/admin/ops/hr/leave/lv-tidak-ada', {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'APPROVED' }),
  });
  assert.equal(notFound.status, 404);

  const approved = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(leaveId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'APPROVED', note: 'Disetujui atasan' }),
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.leave.status, 'approved');
  assert.ok(approved.body.leave.approved_by);
  assert.ok(approved.body.leave.decided_at);
  assert.equal(approved.body.leave.decision_note, 'Disetujui atasan');
  const again = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(leaveId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'REJECTED' }),
  });
  assert.equal(again.status, 409);

  let snap = await api('/api/admin/ops/hr', { headers: auth });
  assert.equal(snap.status, 200);
  let bal = (snap.body.leaveBalances as Array<Record<string, any>>).find((b) => b.employeeId === empId);
  assert.deepEqual(
    { year: bal?.year, entitlement: bal?.entitlementDays, carryover: bal?.carryoverDays, used: bal?.usedDays, remaining: bal?.remainingDays },
    { year, entitlement: 12, carryover: 0, used: 5, remaining: 7 },
  );

  // Saldo khusus: 10 + carryover 2 = 12; terpakai 5 -> sisa 7
  const badBalance = await api('/api/admin/ops/hr/leave/balances', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ employeeId: empId, year, entitlementDays: 400 }),
  });
  assert.equal(badBalance.status, 400);
  const ghostBalance = await api('/api/admin/ops/hr/leave/balances', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ employeeId: 'emp-hantu', year, entitlementDays: 10 }),
  });
  assert.equal(ghostBalance.status, 404);
  const setBalance = await api('/api/admin/ops/hr/leave/balances', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ employeeId: empId, year, entitlementDays: 10, carryoverDays: 2, note: 'Kebijakan 2026' }),
  });
  assert.equal(setBalance.status, 200);
  assert.equal(setBalance.body.balance.entitlement_days, 10);
  assert.equal(setBalance.body.balance.carryover_days, 2);
  // Upsert kedua tidak menggandakan baris
  const setBalanceAgain = await api('/api/admin/ops/hr/leave/balances', {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ employeeId: empId, year, entitlementDays: 11, carryoverDays: 1 }),
  });
  assert.equal(setBalanceAgain.status, 200);

  // Pengajuan 8 hari melebihi sisa 7 hari -> approve 409, status tetap pending
  const tooMany = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: empId,
      leaveType: 'annual',
      startDate: `${year}-07-01`,
      endDate: `${year}-07-08`,
      days: 8,
    }),
  });
  assert.equal(tooMany.status, 201);
  const tooManyId = String(tooMany.body.leave.id);
  const overQuota = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(tooManyId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'APPROVED' }),
  });
  assert.equal(overQuota.status, 409);
  assert.match(String(overQuota.body.error), /Saldo cuti tahunan tidak cukup/);
  snap = await api('/api/admin/ops/hr', { headers: auth });
  const stillPending = (snap.body.leaveRequests as Array<Record<string, any>>).find((l) => l.id === tooManyId);
  assert.equal(stillPending?.status, 'pending');
  bal = (snap.body.leaveBalances as Array<Record<string, any>>).find((b) => b.employeeId === empId);
  assert.equal(bal?.entitlementDays, 11);
  assert.equal(bal?.carryoverDays, 1);
  assert.equal(bal?.usedDays, 5);
  assert.equal(bal?.remainingDays, 7);

  const rejected = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(tooManyId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'REJECTED', note: 'Kuota tidak cukup' }),
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.leave.status, 'rejected');
  assert.equal(rejected.body.leave.decision_note, 'Kuota tidak cukup');
  const rejectAgain = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(tooManyId)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'REJECTED' }),
  });
  assert.equal(rejectAgain.status, 409);

  // Cuti sakit 10 hari tetap bisa disetujui tanpa memakai saldo tahunan
  const sick = await api('/api/admin/ops/hr/leave', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employeeId: empId,
      leaveType: 'sick',
      startDate: `${year}-08-01`,
      endDate: `${year}-08-10`,
      days: 10,
      reason: 'Rawat inap',
    }),
  });
  assert.equal(sick.status, 201);
  const sickApproved = await api(`/api/admin/ops/hr/leave/${encodeURIComponent(sick.body.leave.id)}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ decision: 'APPROVED' }),
  });
  assert.equal(sickApproved.status, 200);
  snap = await api('/api/admin/ops/hr', { headers: auth });
  bal = (snap.body.leaveBalances as Array<Record<string, any>>).find((b) => b.employeeId === empId);
  assert.equal(bal?.usedDays, 5, 'cuti sakit tidak mengurangi saldo cuti tahunan');

  // Nilai bawaan dari Config Registry dipakai bila belum ada saldo khusus
  const draft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ key: 'hr.annual_leave_days', value: 20, reason: 'Uji jatah cuti bawaan' }),
  });
  assert.equal(draft.status, 201);
  const publish = await api(`/api/admin/config/${encodeURIComponent(draft.body.draft.id)}/publish`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(publish.status, 200);
  const emp2 = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      employee_code: 'EMP-CUTI2',
      full_name: 'Siti Cuti',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp2.status, 201);
  snap = await api('/api/admin/ops/hr', { headers: auth });
  const bal2 = (snap.body.leaveBalances as Array<Record<string, any>>).find((b) => b.employeeId === emp2.body.employee.id);
  assert.equal(bal2?.entitlementDays, 20);
  assert.equal(bal2?.usedDays, 0);
  assert.equal(bal2?.remainingDays, 20);
});

test('PGlite: keputusan cuti lewat SQL memakai transaksi, saldo, dan saldo khusus', async () => {
  const db = await PGlite.create();
  try {
    const migrationsDir = join(process.cwd(), 'db', 'migrations');
    for (const name of readdirSync(migrationsDir)
      .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
      .sort()) {
      await db.exec(readFileSync(join(migrationsDir, name), 'utf8'));
    }
    setStoreSqlForTests(pgliteAdapter(db));
    const year = new Date().getFullYear();
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e-cuti','EMP-PG-CUTI','Rani Pg','PKWTT','2026-01-01',3600000)`,
    );

    const bal = await opsRepo.upsertLeaveBalance({
      employeeId: 'e-cuti',
      year,
      entitlementDays: 5,
      carryoverDays: 1,
      note: 'Saldo PG',
      actor: 'owner',
    });
    assert.equal(bal.ok, true);
    if (!bal.ok) return;
    assert.equal(bal.balance.entitlement_days, 5);
    assert.equal(bal.balance.carryover_days, 1);

    const ghost = await opsRepo.createLeaveRequest({
      employeeId: 'e-hantu',
      leaveType: 'annual',
      startDate: `${year}-03-01`,
      endDate: `${year}-03-01`,
      days: 1,
      reason: '',
      actor: 'owner',
    });
    assert.equal(ghost.ok, false);
    if (!ghost.ok) assert.equal(ghost.status, 404);

    const req1 = await opsRepo.createLeaveRequest({
      employeeId: 'e-cuti',
      leaveType: 'annual',
      startDate: `${year}-03-01`,
      endDate: `${year}-03-04`,
      days: 4,
      reason: 'Cuti tahunan',
      actor: 'owner',
    });
    assert.equal(req1.ok, true);
    if (!req1.ok) return;
    const approved = await opsRepo.decideLeaveRequest({
      id: req1.leave.id,
      decision: 'APPROVED',
      note: 'Disetujui SQL',
      actor: 'owner',
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.leave.status, 'approved');
    assert.equal(approved.leave.approved_by, 'owner');
    assert.equal(approved.leave.decision_note, 'Disetujui SQL');

    const row = await db.query<{ status: string; approved_by: string; decision_note: string }>(
      'select status, approved_by, decision_note from leave_requests where id = $1',
      [req1.leave.id],
    );
    assert.equal(row.rows[0]?.status, 'approved');
    assert.equal(row.rows[0]?.approved_by, 'owner');
    assert.equal(row.rows[0]?.decision_note, 'Disetujui SQL');

    const second = await opsRepo.decideLeaveRequest({
      id: req1.leave.id,
      decision: 'REJECTED',
      actor: 'owner',
    });
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.status, 409);

    // 4 hari terpakai dari 6 -> sisa 2; pengajuan 3 hari wajib ditolak 409
    const req2 = await opsRepo.createLeaveRequest({
      employeeId: 'e-cuti',
      leaveType: 'annual',
      startDate: `${year}-04-01`,
      endDate: `${year}-04-03`,
      days: 3,
      reason: 'Melebihi kuota',
      actor: 'owner',
    });
    assert.equal(req2.ok, true);
    if (!req2.ok) return;
    const over = await opsRepo.decideLeaveRequest({
      id: req2.leave.id,
      decision: 'APPROVED',
      actor: 'owner',
    });
    assert.equal(over.ok, false);
    if (!over.ok) {
      assert.equal(over.status, 409);
      assert.match(over.error, /Saldo cuti tahunan tidak cukup/);
    }
    const pendingRow = await db.query<{ status: string }>('select status from leave_requests where id = $1', [
      req2.leave.id,
    ]);
    assert.equal(pendingRow.rows[0]?.status, 'pending');

    const rejected = await opsRepo.decideLeaveRequest({
      id: req2.leave.id,
      decision: 'REJECTED',
      actor: 'owner',
    });
    assert.equal(rejected.ok, true);
    if (rejected.ok) assert.equal(rejected.leave.status, 'rejected');

    const snap = await opsRepo.getHrSnapshot();
    const summary = snap.leaveBalances.find((b) => b.employeeId === 'e-cuti');
    assert.deepEqual(
      {
        year: summary?.year,
        entitlement: summary?.entitlementDays,
        carryover: summary?.carryoverDays,
        used: summary?.usedDays,
        remaining: summary?.remainingDays,
      },
      { year, entitlement: 5, carryover: 1, used: 4, remaining: 2 },
    );
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
