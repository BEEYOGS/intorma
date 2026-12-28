/**
 * Uji keputusan koreksi absensi (Setujui/Tolak):
 * - Hanya role dengan `hr:manage` (bukan PRODUCTION) yang boleh memutuskan.
 * - APPROVED menambah event absensi baru bersumber `adjustment` (append-only),
 *   REJECTED tidak menambah event.
 * - Keputusan kedua atas koreksi yang sama ditolak 409 dan tidak menggandakan event.
 * - Jalur SQL diuji dengan PGlite (termasuk transaksi + `for update`).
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

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-att-adjust-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-att-adjust-secret-32-chars!!';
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

test('API: hanya hr:manage yang bisa memutuskan koreksi; APPROVED mencatat event baru sekali, REJECTED tidak', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerAdjustDecisionPassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  const emp = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-KOREKSI',
      full_name: 'Rani Koreksi',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 3_700_000,
    }),
  });
  assert.equal(emp.status, 201);
  const empId = String(emp.body.employee.id);

  // Tanggal tidak valid pada absensi manual & koreksi HR wajib 400 (bukan 500).
  const badAttendance = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', eventAt: 'bukan-tanggal' }),
  });
  assert.equal(badAttendance.status, 400);
  const badAdjustment = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employeeId: empId,
      eventType: 'clock_in',
      adjustedEventAt: 'bukan-tanggal',
      reason: 'Tanggal salah format',
    }),
  });
  assert.equal(badAdjustment.status, 400);

  const reason = 'Lupa tekan tombol masuk saat tiba di workshop';
  const adjustedAt = '2026-12-27T01:00:00.000Z';
  const req = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', adjustedEventAt: adjustedAt, reason }),
  });
  assert.equal(req.status, 201);
  const adjId = String(req.body.adjustment.id);
  assert.equal(req.body.adjustment.status, 'pending');

  // Role PRODUCTION tidak punya hr:manage -> 403
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('rani-prod');
    const forbidden = await api(`/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adjId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(forbidden.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // Validasi keputusan & id tidak dikenal
  const badDecision = await api(`/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adjId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'MAYBE' }),
  });
  assert.equal(badDecision.status, 400);
  const notFound = await api('/api/admin/ops/hr/attendance/adjustments/adj-tidak-ada', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'APPROVED' }),
  });
  assert.equal(notFound.status, 404);

  // Setujui -> event baru bersumber adjustment, status approved
  const approved = await api(`/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adjId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'APPROVED' }),
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.adjustment.status, 'approved');
  assert.ok(approved.body.adjustment.approved_by, 'approved_by harus terisi aktor yang memutuskan');
  assert.ok(approved.body.adjustment.decided_at, 'decided_at harus terisi waktu keputusan');
  assert.equal(approved.body.event.source, 'adjustment');
  assert.equal(approved.body.event.employee_id, empId);
  assert.equal(approved.body.event.event_type, 'clock_in');
  assert.equal(approved.body.event.event_at, adjustedAt);
  assert.match(String(approved.body.event.note), /Koreksi disetujui/);
  assert.match(String(approved.body.event.note), /Lupa tekan tombol/);
  const approvedEventId = String(approved.body.event.id);

  // Keputusan kedua ditolak 409
  const again = await api(`/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adjId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'REJECTED' }),
  });
  assert.equal(again.status, 409);

  // Pengajuan kedua ditolak -> tidak ada event baru
  const req2 = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_out', adjustedEventAt: '2026-12-27T10:00:00.000Z', reason: 'Pulang lebih awal karena izin' }),
  });
  assert.equal(req2.status, 201);
  const rejected = await api(`/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(req2.body.adjustment.id)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ decision: 'REJECTED' }),
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.adjustment.status, 'rejected');
  assert.equal(rejected.body.event, null);

  const snap = await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${ownerToken}` } });
  assert.equal(snap.status, 200);
  const adjustmentEvents = (snap.body.attendanceEvents as Array<{ id: string; source: string }>).filter(
    (ev) => ev.source === 'adjustment',
  );
  assert.equal(adjustmentEvents.length, 1);
  assert.equal(adjustmentEvents[0]?.id, approvedEventId);
  const row = (snap.body.attendanceAdjustments as Array<{ id: string; status: string }>).find((a) => a.id === adjId);
  assert.equal(row?.status, 'approved');
});

test('PGlite: keputusan koreksi lewat SQL memakai transaksi, menambah event sekali, dan menolak keputusan ulang', async () => {
  const db = await PGlite.create();
  try {
    const migrationsDir = join(process.cwd(), 'db', 'migrations');
    for (const name of readdirSync(migrationsDir)
      .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
      .sort()) {
      await db.exec(readFileSync(join(migrationsDir, name), 'utf8'));
    }
    setStoreSqlForTests(pgliteAdapter(db));
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e-koreksi','EMP-PG-ADJ','Rani Pg','PKWTT','2026-01-01',3600000)`,
    );

    const adjResult = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-koreksi',
      eventType: 'clock_in',
      adjustedEventAt: '2026-12-27T01:15:00.000Z',
      reason: 'Lupa absen masuk di pagi hari',
      actor: 'owner',
    });
    assert.equal(adjResult.ok, true);
    if (!adjResult.ok) return;
    const adj = adjResult.adjustment;

    const approved = await opsRepo.decideAttendanceAdjustment({
      id: adj.id,
      decision: 'APPROVED',
      actor: 'owner',
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.adjustment.status, 'approved');
    assert.equal(approved.adjustment.approved_by, 'owner');
    assert.ok(approved.adjustment.decided_at);
    assert.equal(approved.event?.source, 'adjustment');
    assert.equal(approved.event?.event_at, '2026-12-27T01:15:00.000Z');

    const countEvents = async () => {
      const res = await db.query<{ c: number }>(`select count(*)::int as c from attendance_events where source = 'adjustment'`);
      return Number(res.rows[0]?.c ?? -1);
    };
    assert.equal(await countEvents(), 1);

    const second = await opsRepo.decideAttendanceAdjustment({
      id: adj.id,
      decision: 'REJECTED',
      actor: 'owner',
    });
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.status, 409);
    assert.equal(await countEvents(), 1);

    const adj2Result = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-koreksi',
      eventType: 'clock_out',
      adjustedEventAt: '2026-12-27T10:30:00.000Z',
      reason: 'Salah tekan jam pulang',
      actor: 'owner',
    });
    assert.equal(adj2Result.ok, true);
    if (!adj2Result.ok) return;
    const adj2 = adj2Result.adjustment;
    const rejected = await opsRepo.decideAttendanceAdjustment({
      id: adj2.id,
      decision: 'REJECTED',
      actor: 'owner',
    });
    assert.equal(rejected.ok, true);
    if (rejected.ok) {
      assert.equal(rejected.adjustment.status, 'rejected');
      assert.equal(rejected.event, null);
    }
    assert.equal(await countEvents(), 1);

    const rows = await db.query<{ status: string; approved_by: string | null }>(
      'select status, approved_by from attendance_adjustments where id = $1',
      [adj.id],
    );
    assert.equal(rows.rows[0]?.status, 'approved');
    assert.equal(rows.rows[0]?.approved_by, 'owner');
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
