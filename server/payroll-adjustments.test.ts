/**
 * Uji penyesuaian payroll manual per karyawan & periode (migrasi 0027):
 * - Bonus, komisi, pendapatan lain, penyesuaian pendapatan masuk bruto.
 * - Potongan pekerja (BPJS, PPh, kasbon, lain) mengurangi THP.
 * - Beban pemberi kerja (BPJS, lain) menambah total biaya perusahaan.
 * - Satu baris per (karyawan, periode, jenis); upsert tidak menggandakan.
 * - Periode LOCKED menolak tambah/ubah/hapus penyesuaian (409).
 * - Hanya karyawan pada periode yang sama yang terpengaruh.
 * - Validasi input, karyawan hantu 404, RBAC, dan jalur SQL nyata via PGlite.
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

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-payroll-adj-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-payroll-adj-secret-32-chars!';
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

test('migrasi 0027 idempoten, menegakkan check periode/jenis/nominal/FK, dan menolak rollback saat berisi data', async () => {
  const db = await PGlite.create();
  const m20 = readFileSync(join(process.cwd(), 'db', 'migrations', '0020-hr-ar-incidents.sql'), 'utf8');
  const up = readFileSync(join(process.cwd(), 'db', 'migrations', '0027-payroll-adjustments.sql'), 'utf8');
  const down = readFileSync(join(process.cwd(), 'db', 'migrations', '0027-payroll-adjustments.down.sql'), 'utf8');
  try {
    await db.exec(m20);
    await db.exec(up);
    await db.exec(up);
    await db.query(
      `insert into employees (id, employee_code, full_name, employment_type, employment_start_date, basic_salary)
       values ('e1','EMP-PA','Rani','PKWTT','2026-01-01',4500000)`,
    );
    await assert.rejects(
      db.query(
        `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, updated_by)
         values ('a-bad-month','e1','2027-13','bonus',100000,'owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, updated_by)
         values ('a-bad-kind','e1','2027-01','gaji',100000,'owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, updated_by)
         values ('a-bad-amount','e1','2027-01','bonus',0,'owner')`,
      ),
      /check constraint|violates/i,
    );
    await assert.rejects(
      db.query(
        `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, updated_by)
         values ('a-ghost','e-hantu','2027-01','bonus',100000,'owner')`,
      ),
      /foreign key|violates/i,
    );
    await db.query(
      `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, note, updated_by)
       values ('a1','e1','2027-01','bonus',500000,'Bonus proyek','owner')`,
    );
    await assert.rejects(
      db.query(
        `insert into payroll_adjustments (id, employee_id, period_key, kind, amount, updated_by)
         values ('a2','e1','2027-01','bonus',600000,'owner')`,
      ),
      /unique|duplicate/i,
    );
    await assert.rejects(db.exec(down), /Rollback 0027 ditolak/);
    await db.exec('ROLLBACK;');
    await db.query(`delete from payroll_adjustments where id = 'a1'`);
    await db.exec(down);
    const gone = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='payroll_adjustments'",
    );
    assert.equal(gone.rows[0].n, 0, 'rollback menghapus tabel penyesuaian payroll');
  } finally {
    await db.close();
  }
});

test('API JSON: penyesuaian payroll mengubah bruto/potongan/THP/beban, upsert, validasi, RBAC, dan kunci periode', async () => {
  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerPayrollAdjustPassword!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` };

  const mkEmp = async (code: string, name: string, salary: number) => {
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
        basic_salary: salary,
      }),
    });
    assert.equal(res.status, 201);
    return String(res.body.employee.id);
  };
  const emp1 = await mkEmp('EMP-PA1', 'Rani Payroll', 4_500_000);
  const emp2 = await mkEmp('EMP-PA2', 'Budi Payroll', 4_000_000);

  const putAdj = (body: Record<string, unknown>) =>
    api('/api/admin/ops/payroll/adjustments', { method: 'PUT', headers, body: JSON.stringify(body) });

  // Validasi input
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-13', kind: 'bonus', amount: 1000 })).status, 400);
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'gaji', amount: 1000 })).status, 400);
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 0 })).status, 400);
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: -5 })).status, 400);
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 1000.5 })).status, 400);
  assert.equal((await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 500_000_001 })).status, 400);
  assert.equal(
    (await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 1000, note: 'x'.repeat(201) })).status,
    400,
  );
  const ghostPut = await putAdj({ employeeId: 'emp-hantu', periodKey: '2027-01', kind: 'bonus', amount: 1000 });
  assert.equal(ghostPut.status, 404);
  const ghostDelete = await api('/api/admin/ops/payroll/adjustments/padj-hantu', { method: 'DELETE', headers });
  assert.equal(ghostDelete.status, 404);

  // RBAC: PRODUCTION tidak boleh menambah/menghapus penyesuaian
  const origRoles = (storeRepo as any).getAdminRoles;
  try {
    (storeRepo as any).getAdminRoles = async () => ['PRODUCTION'];
    const prodToken = signAdminToken('prod-payroll-adjust');
    const forbiddenPut = await api('/api/admin/ops/payroll/adjustments', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${prodToken}` },
      body: JSON.stringify({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 1000 }),
    });
    assert.equal(forbiddenPut.status, 403);
    const forbiddenDelete = await api('/api/admin/ops/payroll/adjustments/padj-any', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${prodToken}` },
    });
    assert.equal(forbiddenDelete.status, 403);
  } finally {
    (storeRepo as any).getAdminRoles = origRoles;
  }

  // Upsert bonus: id tetap, nominal berubah, baris tidak bertambah.
  const bonusFirst = await putAdj({
    employeeId: emp1,
    periodKey: '2027-01',
    kind: 'bonus',
    amount: 500_000,
    note: 'Bonus proyek',
  });
  assert.equal(bonusFirst.status, 200);
  const bonusId = String(bonusFirst.body.adjustment.id);
  assert.equal(bonusFirst.body.adjustment.amount, 500_000);
  const bonusSecond = await putAdj({
    employeeId: emp1,
    periodKey: '2027-01',
    kind: 'bonus',
    amount: 600_000,
    note: 'Bonus proyek final',
  });
  assert.equal(bonusSecond.status, 200);
  assert.equal(bonusSecond.body.adjustment.id, bonusId, 'upsert mempertahankan id baris yang sama');
  assert.equal(bonusSecond.body.adjustment.amount, 600_000);
  assert.equal(bonusSecond.body.adjustment.note, 'Bonus proyek final');

  const emp1Kinds: Array<[string, number]> = [
    ['commission', 250_000],
    ['other_earning', 100_000],
    ['adjustment_earning', 50_000],
    ['bpjs_employee', 120_000],
    ['tax', 80_000],
    ['loan_repayment', 60_000],
    ['other_deduction', 40_000],
    ['bpjs_employer', 200_000],
    ['other_employer_cost', 30_000],
  ];
  for (const [kind, amount] of emp1Kinds) {
    const res = await putAdj({ employeeId: emp1, periodKey: '2027-01', kind, amount });
    assert.equal(res.status, 200, `gagal menyimpan ${kind}`);
  }
  const emp2Bonus = await putAdj({ employeeId: emp2, periodKey: '2027-01', kind: 'bonus', amount: 75_000 });
  assert.equal(emp2Bonus.status, 200);
  const nextMonth = await putAdj({ employeeId: emp1, periodKey: '2027-02', kind: 'bonus', amount: 999_000 });
  assert.equal(nextMonth.status, 200);

  let snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.status, 200);
  assert.equal(snap.body.payrollAdjustments.length, 12, '10 jenis emp1 + 1 emp2 + 1 bulan berikutnya');
  assert.equal(
    snap.body.payrollAdjustments.filter((a: any) => a.employee_id === emp1 && a.period_key === '2027-01').length,
    10,
  );
  assert.equal(
    snap.body.payrollAdjustments.filter((a: any) => a.employee_id === emp1 && a.period_key === '2027-01' && a.kind === 'bonus')
      .length,
    1,
    'upsert tidak menggandakan baris bonus',
  );

  // Preview 2027-01: penyesuaian hanya berlaku untuk karyawan & periode terkait.
  const prev = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prev.status, 200);
  const rows = prev.body.period.snapshot_json.rows as any[];
  const row1 = rows.find((r) => r.employeeId === emp1);
  const row2 = rows.find((r) => r.employeeId === emp2);
  assert.ok(row1 && row2);
  assert.equal(row1.payroll.grossPay, 5_500_000, 'bruto = 4,5jt + bonus 600rb + komisi 250rb + lain 100rb + penyesuaian 50rb');
  assert.equal(row1.payroll.employeeDeductions, 300_000, 'potongan = BPJS 120rb + PPh 80rb + kasbon 60rb + lain 40rb');
  assert.equal(row1.payroll.takeHomePay, 5_200_000);
  assert.equal(row1.payroll.employerTotalCost, 5_730_000, 'beban = bruto + BPJS pemberi 200rb + lain 30rb');
  assert.equal(row1.payroll.bonusAmount, 600_000);
  assert.equal(row1.adjustmentEarnings, 1_000_000);
  assert.equal(row1.adjustmentDeductions, 300_000);
  assert.equal(row1.adjustmentEmployerCosts, 230_000);
  assert.equal(row2.payroll.grossPay, 4_075_000, 'bonus emp2 75rb saja, tanpa penyesuaian emp1');
  assert.equal(row2.payroll.employeeDeductions, 0);
  assert.equal(row2.payroll.takeHomePay, 4_075_000);
  assert.equal(row2.payroll.employerTotalCost, 4_075_000);
  assert.equal(prev.body.period.total_gross, 9_575_000);
  assert.equal(prev.body.period.total_deductions, 300_000);
  assert.equal(prev.body.period.total_take_home, 9_275_000);
  assert.equal(prev.body.period.total_employer_cost, 9_805_000);

  // Preview 2027-02: bonus 999rb hanya berlaku bulan itu, bukan 2027-01.
  const prevNext = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-02' }),
  });
  assert.equal(prevNext.status, 200);
  const nextRows = prevNext.body.period.snapshot_json.rows as any[];
  const nextRow1 = nextRows.find((r) => r.employeeId === emp1);
  const nextRow2 = nextRows.find((r) => r.employeeId === emp2);
  assert.equal(nextRow1.payroll.grossPay, 5_499_000);
  assert.equal(nextRow1.payroll.takeHomePay, 5_499_000);
  assert.equal(nextRow2.payroll.grossPay, 4_000_000);

  // Kunci periode 2027-01 -> tolak tambah/ubah/hapus penyesuaian.
  const lock = await api('/api/admin/ops/payroll/periods/2027-01/status', {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetStatus: 'LOCKED' }),
  });
  assert.equal(lock.status, 200);
  const lockedUpdate = await putAdj({ employeeId: emp1, periodKey: '2027-01', kind: 'bonus', amount: 700_000 });
  assert.equal(lockedUpdate.status, 409);
  const lockedNew = await putAdj({ employeeId: emp2, periodKey: '2027-01', kind: 'tax', amount: 10_000 });
  assert.equal(lockedNew.status, 409);
  const lockedDelete = await api(`/api/admin/ops/payroll/adjustments/${encodeURIComponent(bonusId)}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(lockedDelete.status, 409);
  snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.body.payrollAdjustments.length, 12, 'penyesuaian tidak berubah saat periode terkunci');
  assert.equal(
    snap.body.payrollAdjustments.find((a: any) => a.id === bonusId)?.amount,
    600_000,
    'nominal bonus tetap 600rb saat terkunci',
  );

  // Reopen beralasan -> hapus bonus -> preview berikutnya memakai nilai baru.
  const reopen = await api('/api/admin/ops/payroll/periods/2027-01/status', {
    method: 'POST',
    headers,
    body: JSON.stringify({ targetStatus: 'REOPENED_WITH_APPROVAL', reason: 'Koreksi bonus proyek' }),
  });
  assert.equal(reopen.status, 200);
  const del = await api(`/api/admin/ops/payroll/adjustments/${encodeURIComponent(bonusId)}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(del.status, 200);
  assert.equal(del.body.deleted, true);
  assert.equal(del.body.adjustment.kind, 'bonus');
  const delAgain = await api(`/api/admin/ops/payroll/adjustments/${encodeURIComponent(bonusId)}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(delAgain.status, 404);
  snap = await api('/api/admin/ops/hr', { headers });
  assert.equal(snap.body.payrollAdjustments.length, 11);

  const prevAfter = await api('/api/admin/ops/payroll/preview', {
    method: 'POST',
    headers,
    body: JSON.stringify({ periodKey: '2027-01' }),
  });
  assert.equal(prevAfter.status, 200);
  const row1After = (prevAfter.body.period.snapshot_json.rows as any[]).find((r) => r.employeeId === emp1);
  assert.equal(row1After.payroll.grossPay, 4_900_000, 'setelah bonus 600rb dihapus bruto turun menjadi 4,9jt');
  assert.equal(row1After.payroll.takeHomePay, 4_600_000);
  assert.equal(prevAfter.body.period.total_take_home, 8_675_000);
});

test('PGlite: penyesuaian payroll lewat SQL (upsert, lock/reopen, hapus, snapshot, preview)', async () => {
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
         ('e-pa1','EMP-PG-PA1','Rani Pg','PKWTT','2026-01-01',4500000),
         ('e-pa2','EMP-PG-PA2','Budi Pg','PKWTT','2026-01-01',4000000)`,
    );

    const ghost = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-hantu',
      periodKey: '2027-01',
      kind: 'bonus',
      amount: 100_000,
      actor: 'owner',
    });
    assert.equal(ghost.ok, false);
    if (!ghost.ok) assert.equal(ghost.status, 404);
    const badMonth = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-13',
      kind: 'bonus',
      amount: 100_000,
      actor: 'owner',
    });
    assert.equal(badMonth.ok, false);
    if (!badMonth.ok) assert.equal(badMonth.status, 400);
    const badAmount = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'bonus',
      amount: 0,
      actor: 'owner',
    });
    assert.equal(badAmount.ok, false);
    if (!badAmount.ok) assert.equal(badAmount.status, 400);
    const badKind = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'gaji' as any,
      amount: 100_000,
      actor: 'owner',
    });
    assert.equal(badKind.ok, false);
    if (!badKind.ok) assert.equal(badKind.status, 400);

    const first = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'bonus',
      amount: 500_000,
      note: 'Bonus awal',
      actor: 'owner',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.adjustment.updated_by, 'owner');
    const bonusId = first.adjustment.id;

    const second = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'bonus',
      amount: 600_000,
      note: 'Bonus final',
      actor: 'owner',
    });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.adjustment.id, bonusId, 'upsert SQL mempertahankan id');
    assert.equal(second.adjustment.amount, 600_000);
    assert.equal(second.adjustment.note, 'Bonus final');
    const bonusCount = await db.query<{ n: number }>(
      `select count(*)::int as n from payroll_adjustments where employee_id = 'e-pa1' and period_key = '2027-01' and kind = 'bonus'`,
    );
    assert.equal(bonusCount.rows[0].n, 1, 'upsert SQL tidak menggandakan baris');

    for (const [kind, amount] of [
      ['commission', 250_000],
      ['tax', 100_000],
      ['other_employer_cost', 50_000],
    ] as const) {
      const res = await opsRepo.setPayrollAdjustment({
        employeeId: 'e-pa1',
        periodKey: '2027-01',
        kind,
        amount,
        actor: 'owner',
      });
      assert.equal(res.ok, true, `gagal menyimpan ${kind}`);
    }

    const snap = await opsRepo.getHrSnapshot();
    assert.equal(snap.payrollAdjustments.length, 4);
    assert.equal(snap.payrollAdjustments.find((a) => a.id === bonusId)?.amount, 600_000);

    const prev = await opsRepo.generatePayrollPreview('2027-01', 'owner');
    assert.equal(prev.ok, true);
    if (!prev.ok) return;
    const rows = prev.period.snapshot_json.rows as any[];
    const row1 = rows.find((r) => r.employeeId === 'e-pa1');
    const row2 = rows.find((r) => r.employeeId === 'e-pa2');
    assert.equal(row1.payroll.grossPay, 5_350_000, 'bruto = 4,5jt + bonus 600rb + komisi 250rb');
    assert.equal(row1.payroll.employeeDeductions, 100_000);
    assert.equal(row1.payroll.takeHomePay, 5_250_000);
    assert.equal(row1.payroll.employerTotalCost, 5_400_000);
    assert.equal(row2.payroll.grossPay, 4_000_000);
    assert.equal(prev.period.total_gross, 9_350_000);

    const lock = await opsRepo.setPayrollPeriodStatus({
      periodKey: '2027-01',
      targetStatus: 'LOCKED',
      reason: '',
      actor: 'owner',
    });
    assert.equal(lock.ok, true);
    const lockedSet = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'bonus',
      amount: 700_000,
      actor: 'owner',
    });
    assert.equal(lockedSet.ok, false);
    if (!lockedSet.ok) assert.equal(lockedSet.status, 409);
    const lockedNew = await opsRepo.setPayrollAdjustment({
      employeeId: 'e-pa1',
      periodKey: '2027-01',
      kind: 'other_deduction',
      amount: 10_000,
      actor: 'owner',
    });
    assert.equal(lockedNew.ok, false);
    if (!lockedNew.ok) assert.equal(lockedNew.status, 409);
    const lockedClear = await opsRepo.clearPayrollAdjustment({ id: bonusId, actor: 'owner' });
    assert.equal(lockedClear.ok, false);
    if (!lockedClear.ok) assert.equal(lockedClear.status, 409);
    const stillThere = await db.query<{ n: number }>(
      `select count(*)::int as n from payroll_adjustments where id = $1`,
      [bonusId],
    );
    assert.equal(stillThere.rows[0].n, 1, 'baris tetap ada saat periode terkunci');

    const reopen = await opsRepo.setPayrollPeriodStatus({
      periodKey: '2027-01',
      targetStatus: 'REOPENED_WITH_APPROVAL',
      reason: 'Koreksi bonus',
      actor: 'owner',
    });
    assert.equal(reopen.ok, true);
    const cleared = await opsRepo.clearPayrollAdjustment({ id: bonusId, actor: 'owner' });
    assert.equal(cleared.ok, true);
    if (cleared.ok) {
      assert.equal(cleared.deleted, true);
      assert.equal(cleared.adjustment.kind, 'bonus');
    }
    const clearedAgain = await opsRepo.clearPayrollAdjustment({ id: bonusId, actor: 'owner' });
    assert.equal(clearedAgain.ok, false);
    if (!clearedAgain.ok) assert.equal(clearedAgain.status, 404);

    const afterDelete = await opsRepo.generatePayrollPreview('2027-01', 'owner');
    assert.equal(afterDelete.ok, true);
    if (!afterDelete.ok) return;
    const row1After = (afterDelete.period.snapshot_json.rows as any[]).find((r) => r.employeeId === 'e-pa1');
    assert.equal(row1After.payroll.grossPay, 4_750_000);
    assert.equal(row1After.payroll.takeHomePay, 4_650_000);
    assert.equal(afterDelete.period.total_gross, 8_750_000);
    const remaining = await db.query<{ n: number }>('select count(*)::int as n from payroll_adjustments');
    assert.equal(remaining.rows[0].n, 3);
  } finally {
    await db.close();
  }
});
