/**
 * Penjaga UI & aksi Next untuk jadwal kerja khusus per karyawan (migrasi 0026).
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

test('AdminHrPage punya form jadwal khusus karyawan + tombol kembali ke jadwal global', () => {
  assert.match(page, /Jadwal Kerja Khusus per Karyawan/);
  assert.match(page, /\/api\/admin\/ops\/hr\/employees\/\$\{encodeURIComponent\(wsEmpId\)\}\/schedule/);
  assert.match(page, /method: 'POST' \| 'PATCH' \| 'PUT' \| 'DELETE'/);
  assert.match(page, /Simpan Jadwal Khusus/);
  assert.match(page, /Pakai Jadwal Global/);
  assert.match(page, /'DELETE',\s*\n\s*undefined/, 'tombol reset memanggil DELETE tanpa body');
  assert.match(
    page,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md bg-\[var\(--v2-bg-button-contrast\)\] px-4 text-xs font-semibold text-\[var\(--v2-text-inverse\)\] disabled:opacity-50/,
    'tombol simpan jadwal khusus minimal 44px',
  );
  assert.match(
    page,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--v2-border-strong\)\] px-4 text-xs font-semibold disabled:opacity-50/,
    'tombol reset jadwal global minimal 44px',
  );
  assert.match(page, /wsOverrideFor\(wsEmpId\)/);
});

test('aksi Next mendukung employee_schedule & employee_schedule_clear dengan hak hr:manage', () => {
  assert.match(actions, /kind: z\.literal\('employee_schedule'\)/);
  assert.match(actions, /kind: z\.literal\('employee_schedule_clear'\)/);
  assert.match(actions, /opsRepo\.setEmployeeWorkSchedule\(/);
  assert.match(actions, /opsRepo\.clearEmployeeWorkSchedule\(/);
  const block = actions.slice(actions.indexOf("body.kind === 'employee_schedule'"));
  assert.match(block, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
});
