/**
 * Penjaga UI & aksi Next untuk revisi gaji berkala per karyawan (migrasi 0028).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/AdminHrPage.tsx'), 'utf8').replace(/\r\n/g, '\n');
const actions = readFileSync(join(process.cwd(), 'app/api/admin/ops/hr/actions/route.ts'), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const routes = readFileSync(join(process.cwd(), 'server/routes/ops.ts'), 'utf8').replace(/\r\n/g, '\n');

test('AdminHrPage punya form, daftar, dan tombol hapus revisi gaji', () => {
  assert.match(page, /Revisi Gaji Karyawan/);
  assert.match(page, /Revisi berlaku pada preview payroll periode yang tanggal acuannya/);
  assert.match(page, /Simpan Revisi Gaji/);
  assert.match(page, /Daftar Revisi Gaji/);
  assert.match(page, /salaryRevisions/);
  assert.match(page, /'\/api\/admin\/ops\/hr\/salary-revisions'/);
  assert.match(page, /Karyawan revisi gaji/);
  assert.match(page, /Tanggal efektif revisi gaji/);
  assert.match(page, /Gaji pokok revisi/);
  assert.match(page, /Tunjangan tetap revisi/);
  assert.match(page, /Tunjangan tidak tetap revisi/);
  assert.match(page, /Alasan revisi gaji/);
  assert.match(page, /Hapus revisi gaji/);
  const saveIdx = page.indexOf('Simpan Revisi Gaji');
  const saveBlock = page.slice(saveIdx - 500, saveIdx);
  assert.match(
    saveBlock,
    /inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-\[var\(--v2-bg-button-contrast\)\]/,
    'tombol simpan revisi gaji minimal 44px',
  );
  const deleteCallIdx = page.indexOf('`/api/admin/ops/hr/salary-revisions/${encodeURIComponent(r.id)}`');
  assert.ok(deleteCallIdx > 0, 'tombol hapus memanggil endpoint revisi gaji berdasarkan id');
  const messageIdx = page.indexOf('Revisi gaji efektif', deleteCallIdx);
  assert.ok(messageIdx > deleteCallIdx, 'pesan sukses hapus revisi gaji ditemukan');
  const deleteCall = page.slice(deleteCallIdx, messageIdx);
  assert.match(deleteCall, /'DELETE',\s*\n\s*undefined/, 'tombol hapus revisi gaji memanggil DELETE tanpa body');
  const deleteButtonEnd = page.indexOf('</button>', messageIdx);
  const deleteBlock = page.slice(messageIdx, deleteButtonEnd > messageIdx ? deleteButtonEnd : messageIdx + 900);
  assert.match(deleteBlock, /Hapus/, 'tombol hapus revisi gaji berlabel Hapus');
  assert.match(
    deleteBlock,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--v2-danger-border\)\]/,
    'tombol hapus revisi gaji minimal 44px',
  );
});

test('aksi Next mendukung salary_revision & salary_revision_clear dengan hr:manage', () => {
  assert.match(actions, /kind: z\.literal\('salary_revision'\)/);
  assert.match(actions, /kind: z\.literal\('salary_revision_clear'\)/);
  assert.match(actions, /basicSalary: z\.number\(\)\.int\(\)\.min\(1\)\.max\(1_000_000_000\)/);
  assert.match(actions, /opsRepo\.setSalaryRevision\(/);
  assert.match(actions, /opsRepo\.clearSalaryRevision\(/);
  const blockStart = actions.indexOf("if (body.kind === 'salary_revision'");
  const blockEnd = actions.indexOf("if (body.kind === 'payroll_adjustment'", blockStart);
  assert.ok(blockStart > 0 && blockEnd > blockStart, 'blok aksi revisi gaji ditemukan');
  const block = actions.slice(blockStart, blockEnd);
  assert.match(block, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
  assert.doesNotMatch(block, /payroll:view_own/, 'aksi revisi gaji tidak boleh memakai izin payroll:view_own');
  assert.match(block, /effectiveDate: body\.effectiveDate/);
  assert.match(block, /fixedAllowances: body\.fixedAllowances/);
  assert.match(block, /nonFixedAllowances: body\.nonFixedAllowances/);
});

test('route Express revisi gaji memakai validasi, izin hr:manage, dan method PUT/DELETE', () => {
  assert.match(routes, /const salaryRevisionSchema = z\.object\(/);
  assert.match(routes, /effectiveDate: z\.string\(\)\.regex\(\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\)/);
  assert.match(routes, /basicSalary: z\.number\(\)\.int\(\)\.min\(1\)\.max\(1_000_000_000\)/);
  const putBlock = routes.slice(routes.indexOf("app.put('/api/admin/ops/hr/salary-revisions'"));
  assert.match(putBlock.slice(0, 700), /checkAdminPermission\(req, res, 'hr:manage'\)/);
  assert.match(putBlock.slice(0, 1200), /opsRepo\.setSalaryRevision/);
  const delBlock = routes.slice(routes.indexOf("app.delete('/api/admin/ops/hr/salary-revisions/:id'"));
  assert.match(delBlock.slice(0, 600), /checkAdminPermission\(req, res, 'hr:manage'\)/);
  assert.match(delBlock.slice(0, 900), /opsRepo\.clearSalaryRevision/);
});
