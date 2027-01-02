/**
 * Penjaga UI & aksi Next untuk penyesuaian payroll per karyawan & periode (migrasi 0027).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/AdminHrPage.tsx'), 'utf8').replace(/\r\n/g, '\n');
const nextPage = readFileSync(join(process.cwd(), 'app/admin/hr/page.tsx'), 'utf8').replace(/\r\n/g, '\n');
const actions = readFileSync(join(process.cwd(), 'app/api/admin/ops/hr/actions/route.ts'), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const routes = readFileSync(join(process.cwd(), 'server/routes/ops.ts'), 'utf8').replace(/\r\n/g, '\n');

test('AdminHrPage punya form, daftar, dan tombol hapus penyesuaian payroll per periode', () => {
  assert.match(page, /Penyesuaian Payroll per Karyawan/);
  assert.match(page, /PAYROLL_ADJUSTMENT_LABEL/);
  assert.match(page, /bonus: 'Bonus'/);
  assert.match(page, /commission: 'Komisi'/);
  assert.match(page, /other_earning: 'Pendapatan lain'/);
  assert.match(page, /adjustment_earning: 'Penyesuaian pendapatan'/);
  assert.match(page, /bpjs_employee: 'BPJS potongan pekerja'/);
  assert.match(page, /tax: 'PPh 21 potongan pajak'/);
  assert.match(page, /loan_repayment: 'Cicilan kasbon'/);
  assert.match(page, /other_deduction: 'Potongan lain'/);
  assert.match(page, /bpjs_employer: 'BPJS beban pemberi kerja'/);
  assert.match(page, /other_employer_cost: 'Beban pemberi kerja lain'/);
  assert.match(
    page,
    /\.filter\(\(a\) => a\.period_key === periodKey\)/,
    'daftar penyesuaian difilter sesuai periode terpilih',
  );
  assert.match(page, /'\/api\/admin\/ops\/payroll\/adjustments'/);
  assert.match(page, /method.*'PUT'|'PUT'/);
  assert.match(
    page,
    /Simpan Penyesuaian/,
    'tombol simpan penyesuaian payroll harus berlabel jelas',
  );
  const saveBtn = page.slice(page.indexOf('Simpan Penyesuaian') - 500, page.indexOf('Simpan Penyesuaian'));
  assert.match(
    saveBtn,
    /inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-\[var\(--v2-bg-button-contrast\)\]/,
    'tombol simpan penyesuaian minimal 44px',
  );
  const deleteCall = page.slice(page.indexOf('`/api/admin/ops/payroll/adjustments/${encodeURIComponent(a.id)}`'));
  assert.ok(deleteCall.length > 0, 'tombol hapus memanggil endpoint penyesuaian berdasarkan id');
  assert.match(deleteCall, /'DELETE',\s*\n\s*undefined/, 'tombol hapus memanggil DELETE tanpa body');
  const deleteBtn = deleteCall.slice(0, deleteCall.indexOf('Hapus'));
  assert.match(
    deleteBtn,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--v2-danger-border\)\]/,
    'tombol hapus penyesuaian minimal 44px',
  );
  assert.match(page, /Bruto \{rupiah\(p\.total_gross \?\? 0\)\}/);
  assert.match(page, /Rincian \{p\.snapshot_json\.rows!\.length\} karyawan/);
});

test('AdminHrPage menampilkan rekap kehadiran per baris payroll', () => {
  assert.match(page, /attendanceSummary\?: \{/);
  assert.match(page, /Kehadiran: hadir \{r\.attendanceSummary\.presentDays\} hari/);
  assert.match(page, /telat \{r\.attendanceSummary\.lateDays\} hari \(\{r\.attendanceSummary\.lateMinutes\} mnt\)/);
  assert.match(page, /pulang awal \{r\.attendanceSummary\.earlyLeaveDays\} hari/);
  assert.match(page, /kerja bersih \{Math\.floor\(r\.attendanceSummary\.netWorkMinutes \/ 60\)\}j/);
  assert.match(page, /belum absen pulang/);
});

test('grid halaman Next HR punya kolom minmax(0,1fr) di layar sempit', () => {
  assert.match(
    nextPage,
    /className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"/,
    'form karyawan harus grid-cols-1 agar input tidak memaksa lebar di 320px',
  );
  assert.match(
    nextPage,
    /className="grid grid-cols-1 gap-6 lg:grid-cols-2"/,
    'grid dua kolom lembur/payroll harus grid-cols-1 di bawah lg',
  );
  assert.match(
    nextPage,
    /className="grid grid-cols-1 gap-2 sm:grid-cols-2"/,
    'grid lembur harus grid-cols-1 agar Select panjang bisa terpotong (truncate)',
  );
});

test('halaman Next HR menampilkan rincian baris payroll dan rekap kehadiran', () => {
  assert.match(nextPage, /Rincian \{p\.snapshot_json\.rows!\.length\} karyawan/);
  assert.match(
    nextPage,
    /\{r\.attendanceSummary && \(/,
    'baris payroll lama tanpa attendanceSummary tidak boleh membuat halaman crash',
  );
  assert.match(nextPage, /Kehadiran: hadir \{r\.attendanceSummary\.presentDays\} hari/);
  assert.match(nextPage, /telat \{r\.attendanceSummary\.lateDays\} hari \(\{r\.attendanceSummary\.lateMinutes\} mnt\)/);
  assert.match(nextPage, /pulang awal \{r\.attendanceSummary\.earlyLeaveDays\} hari/);
  assert.match(nextPage, /kerja bersih \{Math\.floor\(r\.attendanceSummary\.netWorkMinutes \/ 60\)\}j/);
  assert.match(nextPage, /belum absen pulang/);
  assert.match(nextPage, /Bruto \{rupiah\(p\.total_gross \?\? 0\)\}/);
  assert.doesNotMatch(
    nextPage,
    /anomalies \?\? \[\]\)\.slice\(0,\s*4\)/,
    'anomali payroll di halaman Next tidak boleh dipotong 4 baris',
  );
});

test('tombol aksi HR di halaman Next memenuhi target sentuh minimal 44px', () => {
  assert.doesNotMatch(nextPage, /\bmin-h-9\b/, 'tidak boleh ada tombol min-h-9 (36px) di halaman HR Next');
  for (const label of ['Clock-in', 'Clock-out']) {
    const end = nextPage.indexOf(`>${label}</button>`);
    assert.ok(end > 0, `tombol ${label} harus ada`);
    const start = nextPage.lastIndexOf('<button', end);
    assert.match(nextPage.slice(start, end), /min-h-11/, `tombol ${label} minimal 44px`);
  }
  const approveEnd = nextPage.lastIndexOf('Approve');
  assert.ok(approveEnd > 0, 'tombol Approve harus ada');
  const approveStart = nextPage.lastIndexOf('<button', approveEnd);
  assert.match(nextPage.slice(approveStart, approveEnd), /min-h-11/, 'tombol Approve minimal 44px');
});

test('aksi Next mendukung payroll_adjustment & payroll_adjustment_clear dengan hak payroll', () => {
  assert.match(actions, /PAYROLL_ADJUSTMENT_KINDS/);
  assert.match(actions, /kind: z\.literal\('payroll_adjustment'\)/);
  assert.match(actions, /adjustmentKind: z\.enum\(PAYROLL_ADJUSTMENT_KINDS\)/);
  assert.match(actions, /kind: z\.literal\('payroll_adjustment_clear'\)/);
  assert.match(actions, /opsRepo\.setPayrollAdjustment\(/);
  assert.match(actions, /opsRepo\.clearPayrollAdjustment\(/);
  const block = actions.slice(actions.indexOf("body.kind === 'payroll_adjustment'"));
  assert.match(block, /authorizeNextAdmin\(req, \['payroll:manage', 'payroll:approve'\]\)/);
  assert.match(block, /kind: body\.adjustmentKind/);
  assert.match(block, /amount: body\.amount/);
});

test('route Express penyesuaian payroll memakai validasi, izin payroll, dan method PUT/DELETE', () => {
  assert.match(routes, /PAYROLL_ADJUSTMENT_KINDS/);
  assert.match(routes, /kind: z\.enum\(PAYROLL_ADJUSTMENT_KINDS\)/);
  assert.match(routes, /amount: z\.number\(\)\.int\(\)\.min\(1\)\.max\(500_000_000\)/);
  const putBlock = routes.slice(routes.indexOf("app.put('/api/admin/ops/payroll/adjustments'"));
  assert.match(putBlock.slice(0, 700), /checkAdminAnyPermission\(req, res, \['payroll:manage', 'payroll:approve'\]\)/);
  assert.match(putBlock.slice(0, 1400), /opsRepo\.setPayrollAdjustment/);
  const delBlock = routes.slice(routes.indexOf("app.delete('/api/admin/ops/payroll/adjustments/:id'"));
  assert.match(delBlock.slice(0, 600), /checkAdminAnyPermission\(req, res, \['payroll:manage', 'payroll:approve'\]\)/);
  assert.match(delBlock.slice(0, 1000), /opsRepo\.clearPayrollAdjustment/);
});
