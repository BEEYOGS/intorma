/**
 * Uji revisi gaji berkala per karyawan (migrasi 0028):
 * - Revisi gaji pokok + tunjangan bertanggal efektif; satu baris per
 *   (karyawan, tanggal efektif) dan upsert mempertahankan id.
 * - Payroll preview memakai revisi terbaru yang efektif pada/sebelum tanggal
 *   acuan periode (YYYY-MM-28); sebelum tanggal efektif memakai gaji master.
 * - Revisi berlaku per karyawan; tidak bocor ke karyawan lain.
 * - Validasi tanggal kalender, nominal, karyawan hantu, RBAC, dan jalur SQL
 *   nyata via PGlite (migrasi, upsert, snapshot, preview, hapus).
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

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-salary-rev-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-salary-rev-secret-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const { signAdminToken } = await import('./lib/middleware');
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

test('migrasi 0028 idempoten, menegakkan check nominal/FK/unique, dan menolak rollback saat berisi revisi', async () => {
  const db = await PGlite.create();
  const m20 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0028-employee-salary-revisions.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0028-employee-salary-revisions.down.sql'), 'utf8');
  try {
    await db.exec(m20);
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1','EMP-SR','Rani','PKWTT','2026-01-01',4500000)`,
    );
    await assert.rejects(
      db.query(
        `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, created_by, updated_by)
         values ('sr-bad-base','e1','2027-01-01',0,'owner','owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, fixed_allowances, created_by, updated_by)
         values ('sr-bad-fixed','e1','2027-01-01',5000000,-1,'owner','owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, non_fixed_allowances, created_by, updated_by)
         values ('sr-bad-nonfixed','e1','2027-01-01',5000000,500000001,'owner','owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, created_by, updated_by)
         values ('sr-ghost','e-hantu','2027-01-01',5000000,'owner','owner')`,
      ),
      /foreign key|violates/i,
    );
    await db.query(
      `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, fixed_allowances, reason, created_by, updated_by)
       values ('sr1','e1','2027-01-15',6000000,750000,'Kenaikan tahunan','owner','owner')`,
    );
    await assert.rejects(
      db.query(
        `insert into employee_salary_revisions (id, employee_id, effective_date, basic_salary, created_by, updated_by)
         values ('sr2','e1','2027-01-15',6500000,'owner','owner')`,
      ),
      /unique|duplicate/i,
    );
    await assert.rejects(db.exec(down), /Rollback 0028 ditolak/);
    await db.exec('ROLLBACK;');
    await db.query(`delete from employee_salary_revisions where id = 'sr1'`);
    await db.exec(down);
    const gone = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='employee_salary_revisions'",
    );
    assert.equal(gone.rows[0].n, 0, 'rollback menghapus tabel revisi gaji');
  } finally {
    await db.close();
  }
});

test('API JSON: revisi gaji mengubah preview sesuai tanggal efektif, upsert, validasi, RBAC, dan hapus', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerSalaryRevisionPassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` };

  const mkEmp = async (code: string, name: string, body: Record<string, unknown>) => {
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
        ...body,
      }),
    });
    assert.equal(res.status, 201, `gagal membuat karyawan ${code}: ${JSON.stringify(res.body)}`);
    return String(res.body.employee.id);
  };
  const emp1 = await mkEmp('EMP-SR1', 'Rani Revisi', {
    basic_salary: 4_500_000,
    fixed_allowances: 500_000,
    non_fixed_allowances: 200_000,
  });
  const emp2 = await mkEmp('EMP-SR2', 'Budi Revisi', { basic_salary: 4_000_000 });

  const putRev = (body: Record<string, unknown>) =>
    api('/api/admin/ops/hr/salary-revisions', { method: 'PUT', headers, body: JSON.stringify(body) });

  // Validasi input
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-02-31', basicSalary: 6_000_000 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-1-1', basicSalary: 6_000_000 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '1999-12-31', basicSalary: 6_000_000 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 0 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: -1 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 1.5 })).status, 400);
  assert.equal((await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 1_000_000_001 })).status, 400);
  assert.equal(
    (await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 6_000_000, fixedAllowances: -1 })).status,
    400,
  );
  assert.equal(
    (await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 6_000_000, nonFixedAllowances: 500_000_001 })).status,
    400,
  );
  assert.equal(
    (await putRev({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 6_000_000, reason: 'x'.repeat(201) })).status,
    400,
  );
  const ghostPut = await putRev({ employeeId: 'emp-hantu', effectiveDate: '2027-01-01', basicSalary: 6_000_000 });
  assert.equal(ghostPut.status, 404);
  const ghostDelete = await api('/api/admin/ops/hr/salary-revisions/salrev-hantu', { method: 'DELETE', headers });
  assert.equal(ghostDelete.status, 404);

  // RBAC: PRODUCTION tidak boleh menambah/menghapus revisi gaji
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('prod-salary-rev');
    const forbiddenPut = await api('/api/admin/ops/hr/salary-revisions', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ employeeId: emp1, effectiveDate: '2027-01-01', basicSalary: 6_000_000 }),
    });
    assert.equal(forbiddenPut.status, 403);
    const forbiddenDelete = await api('/api/admin/ops/hr/salary-revisions/salrev-any', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${prodToken}` },
    });
    assert.equal(forbiddenDelete.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // Upsert tanggal efektif sama: id tetap, nominal & alasan diperbarui.
  const first = await putRev({
    employeeId: emp1,
    effectiveDate: '2027-01-15',
    basicSalary: 6_000_000,
    fixedAllowances: 750_000,
    nonFixedAllowances: 300_000,
    reason: 'Kenaikan awal',
  });
  assert.equal(first.status, 200);
  const revId = String(first.body.revision.id);
  const second = await putRev({
    employeeId: emp1,
    effectiveDate: '2027-01-15',
    basicSalary: 6_500_000,
    fixedAllowances: 750_000,
    nonFixedAllowances: 300_000,
    reason: 'Kenaikan tahunan final',
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.revision.id, revId, 'upsert mempertahankan id revisi');
  assert.equal(second.body.revision.basic_salary, 6_500_000);
  assert.equal(second.body.revision.reason, 'Kenaikan tahunan final');

  let snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.status, 200);
  assert.equal(snap.body.salaryRevisions.length, 1, 'upsert tanggal sama tidak menggandakan baris');
  assert.equal(snap.body.salaryRevisions[0].id, revId);

  // Preview sebelum tanggal efektif: pakai gaji master.
  const prevBefore = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2026-12' }),
  });
  assert.equal(prevBefore.status, 200);
  const beforeRows = prevBefore.body.period.snapshot_json.rows as any[];
  const before1 = beforeRows.find((r) => r.employeeId === emp1);
  const before2 = beforeRows.find((r) => r.employeeId === emp2);
  assert.equal(before1.payroll.grossPay, 5_200_000, '4,5jt + 500rb + 200rb gaji master');
  assert.equal(before1.payroll.takeHomePay, 5_200_000);
  assert.equal(before1.salaryRevisionId, null);
  assert.equal(before1.salaryEffectiveDate, null);
  assert.equal(before2.payroll.grossPay, 4_000_000);
  assert.equal(before2.salaryRevisionId, null);

  // Preview Januari 2027: revisi 15 Jan berlaku untuk karyawan emp1 saja.
  const prevJan = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prevJan.status, 200);
  const janRows = prevJan.body.period.snapshot_json.rows as any[];
  const jan1 = janRows.find((r) => r.employeeId === emp1);
  const jan2 = janRows.find((r) => r.employeeId === emp2);
  assert.equal(jan1.payroll.grossPay, 7_550_000, '6,5jt + 750rb + 300rb revisi Jan');
  assert.equal(jan1.payroll.takeHomePay, 7_550_000);
  assert.equal(jan1.payroll.employerTotalCost, 7_550_000);
  assert.equal(jan1.salaryRevisionId, revId);
  assert.equal(jan1.salaryEffectiveDate, '2027-01-15');
  assert.equal(jan2.payroll.grossPay, 4_000_000, 'karyawan lain tetap gaji master');
  assert.equal(jan2.salaryRevisionId, null);
  assert.equal(prevJan.body.period.total_gross, 11_550_000);

  // Revisi 29 Jan (setelah tanggal acuan 28 Jan) belum berlaku di Januari, berlaku Februari.
  const janLate = await putRev({
    employeeId: emp1,
    effectiveDate: '2027-01-29',
    basicSalary: 8_000_000,
    fixedAllowances: 900_000,
    nonFixedAllowances: 100_000,
    reason: 'Promosi',
  });
  assert.equal(janLate.status, 200);
  const lateId = String(janLate.body.revision.id);
  const prevJanAgain = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prevJanAgain.status, 200);
  const janAgain1 = (prevJanAgain.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === emp1);
  assert.equal(janAgain1.salaryRevisionId, revId, 'revisi 29 Jan belum menggantikan revisi 15 Jan di Januari');
  assert.equal(janAgain1.payroll.grossPay, 7_550_000);
  const prevFeb = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-02' }),
  });
  assert.equal(prevFeb.status, 200);
  const feb1 = (prevFeb.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === emp1);
  assert.equal(feb1.salaryRevisionId, lateId);
  assert.equal(feb1.salaryEffectiveDate, '2027-01-29');
  assert.equal(feb1.payroll.grossPay, 9_000_000, '8jt + 900rb + 100rb revisi 29 Jan');

  // Hapus revisi 15 Jan: Januari kembali ke master; Februari tetap pakai revisi 29 Jan.
  const del = await api(`/api/admin/ops/hr/salary-revisions/${encodeURIComponent(revId)}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(del.status, 200);
  assert.equal(del.body.deleted, true);
  assert.equal(del.body.revision.effective_date, '2027-01-15');
  const delAgain = await api(`/api/admin/ops/hr/salary-revisions/${encodeURIComponent(revId)}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(delAgain.status, 404);
  snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.body.salaryRevisions.length, 1);
  const prevJanAfter = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prevJanAfter.status, 200);
  const janAfter1 = (prevJanAfter.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === emp1);
  assert.equal(janAfter1.salaryRevisionId, null);
  assert.equal(janAfter1.payroll.grossPay, 5_200_000, 'setelah revisi 15 Jan dihapus, Januari kembali ke gaji master');
  const prevFebAfter = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-02' }),
  });
  assert.equal(prevFebAfter.status, 200);
  const febAfter1 = (prevFebAfter.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === emp1);
  assert.equal(febAfter1.salaryRevisionId, lateId);
  assert.equal(febAfter1.payroll.grossPay, 9_000_000);
});

test('PGlite: revisi gaji lewat SQL (validasi, upsert, snapshot, preview, hapus)', async () => {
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
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary, fixed_allowances)
       values
         ('e-sr1','EMP-PG-SR1','Rani Pg','PKWTT','2026-01-01',4500000,500000),
         ('e-sr2','EMP-PG-SR2','Budi Pg','PKWTT','2026-01-01',4000000,0)`,
    );

    const badDate = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-02-31',
      basicSalary: 6_000_000,
      actor: 'owner',
    });
    assert.equal(badDate.ok, false);
    if (!badDate.ok) assert.equal(badDate.status, 400);
    const ghost = await opsRepo.setSalaryRevision({
      employeeId: 'e-hantu',
      effectiveDate: '2027-01-15',
      basicSalary: 6_000_000,
      actor: 'owner',
    });
    assert.equal(ghost.ok, false);
    if (!ghost.ok) assert.equal(ghost.status, 404);
    const badBasic = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-01-15',
      basicSalary: 0,
      actor: 'owner',
    });
    assert.equal(badBasic.ok, false);
    if (!badBasic.ok) assert.equal(badBasic.status, 400);
    const badAllowance = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-01-15',
      basicSalary: 6_000_000,
      fixedAllowances: -1,
      actor: 'owner',
    });
    assert.equal(badAllowance.ok, false);
    if (!badAllowance.ok) assert.equal(badAllowance.status, 400);
    const badNonFixed = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-01-15',
      basicSalary: 6_000_000,
      nonFixedAllowances: 500_000_001,
      actor: 'owner',
    });
    assert.equal(badNonFixed.ok, false);
    if (!badNonFixed.ok) assert.equal(badNonFixed.status, 400);

    const first = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-01-15',
      basicSalary: 6_000_000,
      fixedAllowances: 750_000,
      nonFixedAllowances: 250_000,
      reason: 'Kenaikan awal',
      actor: 'owner',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.revision.created_by, 'owner');
    assert.equal(first.revision.effective_date, '2027-01-15');
    const revId = first.revision.id;

    const second = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-01-15',
      basicSalary: 6_500_000,
      fixedAllowances: 750_000,
      nonFixedAllowances: 250_000,
      reason: 'Kenaikan final',
      actor: 'owner',
    });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.revision.id, revId, 'upsert SQL mempertahankan id');
    assert.equal(second.revision.basic_salary, 6_500_000);
    assert.equal(second.revision.reason, 'Kenaikan final');
    assert.equal(second.revision.created_at, first.revision.created_at, 'created_at tidak berubah saat upsert');
    assert.equal(second.revision.updated_by, 'owner');
    const countRows = await db.query<{ n: number }>(
      `select count(*)::int as n from employee_salary_revisions where employee_id = 'e-sr1' and effective_date = '2027-01-15'`,
    );
    assert.equal(countRows.rows[0].n, 1, 'upsert SQL tidak menggandakan baris');

    const snap = await opsRepo.getHrSnapshot();
    assert.equal(snap.salaryRevisions.length, 1);
    assert.equal(snap.salaryRevisions[0].id, revId);
    assert.equal(snap.salaryRevisions[0].basic_salary, 6_500_000);
    assert.equal(snap.salaryRevisions[0].fixed_allowances, 750_000);
    assert.equal(snap.salaryRevisions[0].non_fixed_allowances, 250_000);

    const prev = await opsRepo.generatePayrollPreview('2027-01', 'owner');
    assert.equal(prev.ok, true);
    if (!prev.ok) return;
    const rows = prev.period.snapshot_json.rows as any[];
    const row1 = rows.find((r) => r.employeeId === 'e-sr1');
    const row2 = rows.find((r) => r.employeeId === 'e-sr2');
    assert.equal(row1.payroll.grossPay, 7_500_000, '6,5jt + 750rb + 250rb revisi SQL');
    assert.equal(row1.payroll.takeHomePay, 7_500_000);
    assert.equal(row1.salaryRevisionId, revId);
    assert.equal(row1.salaryEffectiveDate, '2027-01-15');
    assert.equal(row2.payroll.grossPay, 4_000_000, 'karyawan lain memakai gaji master');
    assert.equal(row2.salaryRevisionId, null);
    assert.equal(prev.period.total_gross, 11_500_000);

    const future = await opsRepo.setSalaryRevision({
      employeeId: 'e-sr1',
      effectiveDate: '2027-02-01',
      basicSalary: 8_000_000,
      actor: 'owner',
    });
    assert.equal(future.ok, true);
    if (!future.ok) return;
    const prevFeb = await opsRepo.generatePayrollPreview('2027-02', 'owner');
    assert.equal(prevFeb.ok, true);
    if (!prevFeb.ok) return;
    const feb1 = (prevFeb.period.snapshot_json.rows as any[]).find((r) => r.employeeId === 'e-sr1');
    assert.equal(feb1.payroll.grossPay, 8_000_000);
    assert.equal(feb1.salaryRevisionId, future.revision.id);
    const prevJanAgain = await opsRepo.generatePayrollPreview('2027-01', 'owner');
    assert.equal(prevJanAgain.ok, true);
    if (!prevJanAgain.ok) return;
    const janAgain1 = (prevJanAgain.period.snapshot_json.rows as any[]).find((r) => r.employeeId === 'e-sr1');
    assert.equal(janAgain1.payroll.grossPay, 7_500_000, 'revisi Februari tidak memengaruhi preview Januari');

    const cleared = await opsRepo.clearSalaryRevision({ id: revId, actor: 'owner' });
    assert.equal(cleared.ok, true);
    if (cleared.ok) {
      assert.equal(cleared.deleted, true);
      assert.equal(cleared.revision.effective_date, '2027-01-15');
    }
    const clearedAgain = await opsRepo.clearSalaryRevision({ id: revId, actor: 'owner' });
    assert.equal(clearedAgain.ok, false);
    if (!clearedAgain.ok) assert.equal(clearedAgain.status, 404);
    const afterDelete = await opsRepo.generatePayrollPreview('2027-01', 'owner');
    assert.equal(afterDelete.ok, true);
    if (!afterDelete.ok) return;
    const janAfter1 = (afterDelete.period.snapshot_json.rows as any[]).find((r) => r.employeeId === 'e-sr1');
    assert.equal(janAfter1.payroll.grossPay, 5_000_000, 'kembali ke gaji master 4,5jt + 500rb tunjangan');
    assert.equal(janAfter1.salaryRevisionId, null);
    const remaining = await db.query<{ n: number }>('select count(*)::int as n from employee_salary_revisions');
    assert.equal(remaining.rows[0].n, 1, 'revisi Februari masih tersisa');
  } finally {
    await db.close();
  }
});
