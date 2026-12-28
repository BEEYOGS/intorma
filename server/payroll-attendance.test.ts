/**
 * Uji integrasi rekap absensi di preview payroll + validasi originalEventId:
 * - Preview payroll memuat sumber periode (absensi, lembur, cuti) yang
 *   dibatasi per periode, bukan snapshot 100 baris terbaru.
 * - `attendanceSummary` per karyawan menghitung hari hadir, telat, pulang
 *   awal, dan jam kerja bersih dari event absensi (termasuk koreksi disetujui).
 * - Lembur/cuti yang lebih tua dari 100 entri terbaru tetap dihitung.
 * - `originalEventId` pada koreksi absensi harus milik karyawan yang sama.
 * - Jalur SQL diuji nyata dengan PGlite + seluruh migrasi.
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
import type { PgCompatSql } from './store';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-payroll-att-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-payroll-att-secret-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { storeRepo, setStoreSqlForTests } = await import('./store');
const { opsRepo } = await import('./lib/ops-store');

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

const EXPECTED_TWO_DAYS = {
  presentDays: 2,
  lateDays: 1,
  lateMinutes: 30,
  earlyLeaveDays: 1,
  earlyLeaveMinutes: 60,
  missingClockOutDays: 0,
  breakMinutes: 60,
  netWorkMinutes: 450 + 480,
};

test('API JSON: preview payroll memuat rekap absensi & sumber periode walau >100 entri lebih baru', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerPayrollAttPassword!' }),
  });
  assert.equal(boot.status, 201);
  const token = String(boot.body.token);
  const authHeaders = { 'content-type': 'application/json', authorization: `Bearer ${token}` };

  const empRes = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      employee_code: 'EMP-ABS',
      full_name: 'Ayu Absensi',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G2',
      employment_start_date: '2026-01-01',
      basic_salary: 4_000_000,
    }),
  });
  assert.equal(empRes.status, 201);
  const empId = String(empRes.body.employee.id);

  const attend = async (eventType: string, eventAt: string) => {
    const res = await api('/api/admin/ops/hr/attendance', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ employeeId: empId, eventType, eventAt }),
    });
    assert.equal(res.status, 201, `absensi ${eventType} ${eventAt} tersimpan`);
    return res.body.event;
  };

  // Hari 1: masuk 08:30 WIB (telat 30m), pulang 16:00 WIB (pulang awal 60m).
  await attend('clock_in', '2027-03-01T01:30:00.000Z');
  await attend('clock_out', '2027-03-01T09:00:00.000Z');
  // Hari 2: masuk 08:00, istirahat 10:00-11:00, pulang 17:00 -> bersih 8 jam.
  await attend('clock_in', '2027-03-02T01:00:00.000Z');
  await attend('break_start', '2027-03-02T03:00:00.000Z');
  await attend('break_end', '2027-03-02T04:00:00.000Z');
  await attend('clock_out', '2027-03-02T10:00:00.000Z');

  // Lembur 2 jam disetujui di periode yang sama.
  const otRes = await api('/api/admin/ops/hr/overtime', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      employeeId: empId,
      workDate: '2027-03-10',
      hours: 2,
      reason: 'Kejar pesanan undangan',
      workerConsented: true,
    }),
  });
  assert.equal(otRes.status, 201);
  const otApprove = await api(`/api/admin/ops/hr/overtime/${encodeURIComponent(otRes.body.overtime.id)}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ decision: 'APPROVED_AND_VERIFIED' }),
  });
  assert.equal(otApprove.status, 200);

  const preview = async () => {
    const res = await api('/api/admin/ops/payroll/preview', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ periodKey: '2027-03' }),
    });
    assert.equal(res.status, 200);
    const row = (res.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === empId);
    assert.ok(row, 'baris payroll karyawan ada');
    return { period: res.body.period, row };
  };

  const beforeFillers = await preview();
  assert.deepEqual(beforeFillers.row.attendanceSummary, EXPECTED_TWO_DAYS);
  assert.equal(beforeFillers.row.overtimeEligibleHours, 2);
  assert.ok(beforeFillers.row.payroll.grossPay > 4_000_000, 'lembur disetujui menambah upah bruto');
  const anomaliesJoined = (beforeFillers.period.snapshot_json.anomalies as string[]).join('\n');
  assert.match(anomaliesJoined, /terlambat 1 hari \(total 30 menit\)/);
  assert.match(anomaliesJoined, /pulang lebih awal 1 hari \(total 60 menit\)/);

  // Koreksi disetujui: event asli hari ke-3 tepat waktu digeser jadi telat 30 menit.
  const day3In = await attend('clock_in', '2027-03-03T01:00:00.000Z');
  await attend('clock_out', '2027-03-03T10:00:00.000Z');
  const adjReq = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      employeeId: empId,
      originalEventId: day3In.id,
      eventType: 'clock_in',
      adjustedEventAt: '2027-03-03T01:30:00.000Z',
      reason: 'Koreksi jam masuk hari ketiga',
    }),
  });
  assert.equal(adjReq.status, 201);
  assert.equal(adjReq.body.adjustment.original_event_id, day3In.id);
  const adjApprove = await api(
    `/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adjReq.body.adjustment.id)}`,
    { method: 'PATCH', headers: authHeaders, body: JSON.stringify({ decision: 'APPROVED' }) },
  );
  assert.equal(adjApprove.status, 200);

  const afterAdjust = await preview();
  assert.equal(afterAdjust.row.attendanceSummary.presentDays, 3);
  assert.equal(afterAdjust.row.attendanceSummary.lateDays, 2, 'event asli digugurkan, koreksi telat dihitung');
  assert.equal(afterAdjust.row.attendanceSummary.lateMinutes, 60);

  // Isi >100 event & lembur yang lebih baru di April 2027 agar snapshot HR memotong data Maret.
  for (let i = 0; i < 105; i += 1) {
    const res = await opsRepo.recordAttendance({
      employeeId: empId,
      eventType: 'clock_in',
      eventAt: `2027-04-${String((i % 28) + 1).padStart(2, '0')}T01:00:00.000Z`,
      actor: 'owner',
    });
    assert.equal(res.ok, true);
  }
  for (let i = 0; i < 101; i += 1) {
    await opsRepo.createOvertimeRequest({
      employeeId: empId,
      workDate: '2027-04-15',
      hours: 1,
      reason: 'Filler April',
      workerConsented: true,
      actor: 'owner',
    });
  }
  const snap = await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${token}` } });
  assert.equal(snap.status, 200);
  assert.equal(snap.body.attendanceEvents.some((ev: any) => String(ev.event_at).startsWith('2027-03')), false, 'snapshot memang terpotong');
  assert.equal(snap.body.overtimeRequests.some((ot: any) => String(ot.work_date).startsWith('2027-03')), false, 'snapshot lembur memang terpotong');

  const afterFillers = await preview();
  assert.equal(afterFillers.row.attendanceSummary.presentDays, 3, 'absensi Maret tetap terbaca walau >100 event baru');
  assert.equal(afterFillers.row.attendanceSummary.lateDays, 2);
  assert.equal(afterFillers.row.overtimeEligibleHours, 2, 'lembur Maret tetap terbaca walau >100 lembur baru');
  assert.equal(
    afterFillers.row.payroll.grossPay,
    beforeFillers.row.payroll.grossPay,
    'upah bruto Maret tidak berubah walau >100 entri April',
  );
});

test('API JSON: originalEventId harus event milik karyawan yang sama', async () => {
  const boot = await api('/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerPayrollAttPassword!' }),
  });
  let token = String(boot.body.token ?? '');
  if (!token) {
    const boot2 = await api('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'OwnerPayrollAttPassword!' }),
    });
    token = String(boot2.body.token ?? '');
  }
  assert.ok(token);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };

  const createEmp = async (code: string, name: string) => {
    const res = await api('/api/admin/ops/hr/employees', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        employee_code: code,
        full_name: name,
        employment_type: 'PKWTT',
        regency_code: '6172',
        job_grade: 'G2',
        employment_start_date: '2026-01-01',
        basic_salary: 4_000_000,
      }),
    });
    assert.equal(res.status, 201);
    return String(res.body.employee.id);
  };
  const empA = await createEmp('EMP-ADJA', 'Andi Pertama');
  const empB = await createEmp('EMP-ADJB', 'Budi Kedua');

  const evA = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: empA, eventType: 'clock_in', eventAt: '2027-05-03T01:00:00.000Z' }),
  });
  assert.equal(evA.status, 201);
  const evB = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers,
    body: JSON.stringify({ employeeId: empB, eventType: 'clock_in', eventAt: '2027-05-03T01:00:00.000Z' }),
  });
  assert.equal(evB.status, 201);

  const payload = (originalEventId: string) => ({
    employeeId: empA,
    originalEventId,
    eventType: 'clock_in',
    adjustedEventAt: '2027-05-03T01:15:00.000Z',
    reason: 'Koreksi jam masuk Andi',
  });
  const ghost = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload('att-tidak-ada')),
  });
  assert.equal(ghost.status, 404);
  const otherEmp = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload(evB.body.event.id)),
  });
  assert.equal(otherEmp.status, 404, 'event karyawan lain ditolak');

  const snapBefore = await api('/api/admin/ops/hr', { headers: { authorization: `Bearer ${token}` } });
  assert.equal(snapBefore.body.attendanceAdjustments.some((a: any) => a.employee_id === empA), false, 'tidak ada koreksi tersimpan dari permintaan gagal');

  const valid = await api('/api/admin/ops/hr/attendance/adjustments', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload(evA.body.event.id)),
  });
  assert.equal(valid.status, 201);
  assert.equal(valid.body.adjustment.original_event_id, evA.body.event.id);
});

test('PGlite SQL: preview periode memuat absensi/lembur/cuti lama walau >100 baris baru', async () => {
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
       values
         ('e-pg-abs','EMP-PG-ABS','Rani Pg Absensi','PKWTT','2026-01-01',4000000),
         ('e-pg-shift','EMP-PG-SHIFT','Sandi Pg Shift','PKWTT','2026-01-01',4000000)`,
    );
    const shiftSet = await opsRepo.setEmployeeWorkSchedule({
      employeeId: 'e-pg-shift',
      shiftStartTime: '09:00',
      shiftEndTime: '18:00',
      breakDurationMinutes: 60,
      lateToleranceMinutes: 0,
      actor: 'owner',
    });
    assert.equal(shiftSet.ok, true);
    const shiftRecord = async (eventType: 'clock_in' | 'clock_out', eventAt: string) => {
      const res = await opsRepo.recordAttendance({ employeeId: 'e-pg-shift', eventType, eventAt, actor: 'owner' });
      if (!res.ok) throw new Error(res.error);
    };
    // 08:30 WIB masuk (tidak telat untuk shift 09:00), pulang 17:00 WIB (pulang awal 60 menit).
    await shiftRecord('clock_in', '2027-03-04T01:30:00.000Z');
    await shiftRecord('clock_out', '2027-03-04T10:00:00.000Z');

    const record = async (eventType: 'clock_in' | 'clock_out' | 'break_start' | 'break_end', eventAt: string) => {
      const res = await opsRepo.recordAttendance({ employeeId: 'e-pg-abs', eventType, eventAt, actor: 'owner' });
      if (!res.ok) throw new Error(res.error);
      return res.event;
    };
    await record('clock_in', '2027-03-01T01:30:00.000Z');
    await record('clock_out', '2027-03-01T09:00:00.000Z');
    await record('clock_in', '2027-03-02T01:00:00.000Z');
    await record('break_start', '2027-03-02T03:00:00.000Z');
    await record('break_end', '2027-03-02T04:00:00.000Z');
    await record('clock_out', '2027-03-02T10:00:00.000Z');
    const day3In = await record('clock_in', '2027-03-03T01:00:00.000Z');
    await record('clock_out', '2027-03-03T10:00:00.000Z');

    const ot = await opsRepo.createOvertimeRequest({
      employeeId: 'e-pg-abs',
      workDate: '2027-03-10',
      hours: 2,
      reason: 'Lembur Maret SQL',
      workerConsented: true,
      actor: 'owner',
    });
    const otDecision = await opsRepo.decideOvertime({ id: ot.id, decision: 'APPROVED_AND_VERIFIED', actor: 'owner' });
    if (!otDecision.ok) throw new Error(otDecision.error);

    const leave = await opsRepo.createLeaveRequest({
      employeeId: 'e-pg-abs',
      leaveType: 'unpaid',
      startDate: '2027-03-20',
      endDate: '2027-03-21',
      days: 2,
      reason: 'Keperluan keluarga',
      actor: 'owner',
    });
    if (!leave.ok) throw new Error(leave.error);
    const leaveDecision = await opsRepo.decideLeaveRequest({
      id: leave.leave.id,
      decision: 'APPROVED',
      note: 'Disetujui',
      actor: 'owner',
    });
    if (!leaveDecision.ok) throw new Error(leaveDecision.error);

    // originalEventId tidak dikenal ditolak di jalur SQL
    const ghost = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-pg-abs',
      originalEventId: 'att-hantu',
      eventType: 'clock_in',
      adjustedEventAt: '2027-03-03T01:30:00.000Z',
      reason: 'Koreksi jam masuk SQL',
      actor: 'owner',
    });
    assert.equal(ghost.ok, false);
    if (!ghost.ok) assert.equal(ghost.status, 404);

    const adj = await opsRepo.requestAttendanceAdjustment({
      employeeId: 'e-pg-abs',
      originalEventId: day3In.id,
      eventType: 'clock_in',
      adjustedEventAt: '2027-03-03T01:30:00.000Z',
      reason: 'Koreksi jam masuk SQL',
      actor: 'owner',
    });
    if (!adj.ok) throw new Error(adj.error);
    const decided = await opsRepo.decideAttendanceAdjustment({ id: adj.adjustment.id, decision: 'APPROVED', actor: 'owner' });
    if (!decided.ok) throw new Error(decided.error);

    // Isi >100 baris April 2027 yang lebih baru dari data Maret.
    await db.exec(`
      insert into attendance_events (id, employee_id, event_type, event_at, source, note, recorded_by)
      select 'fill-att-' || g, 'e-pg-abs', 'clock_in',
             timestamptz '2027-04-01T01:00:00Z' + (g || ' minutes')::interval, 'app', '', 'owner'
        from generate_series(1, 110) g;
      insert into overtime_requests (id, employee_id, work_date, hours, reason, worker_consented, status, requested_by, approved_by, created_at, decided_at)
      select 'fill-ot-' || g, 'e-pg-abs', date '2027-04-15', 1, 'Filler April', true, 'APPROVED_AND_VERIFIED', 'owner', 'owner',
             timestamptz '2027-04-01T00:00:00Z' + (g || ' minutes')::interval, timestamptz '2027-04-01T00:00:00Z'
        from generate_series(1, 110) g;
      insert into leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, requested_by, approved_by, created_at, decided_at)
      select 'fill-lv-' || g, 'e-pg-abs', 'unpaid', date '2027-04-10', date '2027-04-10', 1, 'Filler April', 'approved', 'owner', 'owner',
             timestamptz '2027-04-01T00:00:00Z' + (g || ' minutes')::interval, timestamptz '2027-04-01T00:00:00Z'
        from generate_series(1, 110) g;
    `);

    const snapshot = await opsRepo.getHrSnapshot();
    assert.equal(snapshot.attendanceEvents.some((ev) => ev.event_at.startsWith('2027-03')), false, 'snapshot SQL memang memotong 100 event terbaru');
    assert.equal(snapshot.overtimeRequests.some((o) => o.work_date.startsWith('2027-03')), false, 'snapshot SQL memotong lembur Maret');
    assert.equal(snapshot.leaveRequests.some((l) => l.start_date.startsWith('2027-03')), false, 'snapshot SQL memotong cuti Maret');

    const prev = await opsRepo.generatePayrollPreview('2027-03', 'owner');
    if (!prev.ok) throw new Error(prev.error);
    const row = (prev.period.snapshot_json.rows ?? []).find((r) => r.employeeId === 'e-pg-abs');
    assert.ok(row);
    assert.deepEqual(row.attendanceSummary, {
      presentDays: 3,
      lateDays: 2,
      lateMinutes: 60,
      earlyLeaveDays: 1,
      earlyLeaveMinutes: 60,
      missingClockOutDays: 0,
      breakMinutes: 60,
      // Hari 3: koreksi disetujui menggeser masuk 08:00 -> 08:30, pulang 17:00 = 510 menit bersih.
      netWorkMinutes: 450 + 480 + 510,
    });
    assert.equal(row.overtimeEligibleHours, 2, 'lembur Maret dihitung lewat query periode SQL');
    assert.ok(row.payroll.grossPay > 4_000_000, 'lembur Maret menambah upah bruto di jalur SQL');
    assert.ok(row.payroll.unpaidAbsenceDeduction > 0, 'cuti unpaid Maret 2 hari memotong upah di jalur SQL');

    const shiftRow = (prev.period.snapshot_json.rows ?? []).find((r) => r.employeeId === 'e-pg-shift');
    assert.ok(shiftRow);
    assert.deepEqual(shiftRow.attendanceSummary, {
      presentDays: 1,
      lateDays: 0,
      lateMinutes: 0,
      earlyLeaveDays: 1,
      earlyLeaveMinutes: 60,
      missingClockOutDays: 0,
      breakMinutes: 0,
      netWorkMinutes: 510,
    }, 'jadwal khusus karyawan (09:00-18:00) dipakai di rekap, bukan jadwal global 08:00');
    const anomalies = (prev.period.snapshot_json.anomalies ?? []).join('\n');
    assert.match(anomalies, /terlambat 2 hari \(total 60 menit\)/);
  } finally {
    setStoreSqlForTests(null);
    await db.close();
  }
});
