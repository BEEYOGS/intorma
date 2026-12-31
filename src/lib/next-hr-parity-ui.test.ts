/**
 * Penjaga parity halaman Next.js `/admin/hr`: form cuti & saldo, koreksi
 * absensi, jadwal kerja khusus, revisi gaji, penyesuaian payroll, reopen
 * periode, serta aksi Next yang sebelumnya hanya ada di SPA/rute Express.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const nextPage = readFileSync(join(process.cwd(), 'app/admin/hr/page.tsx'), 'utf8').replace(/\r\n/g, '\n');
const actions = readFileSync(join(process.cwd(), 'app/api/admin/ops/hr/actions/route.ts'), 'utf8').replace(
  /\r\n/g,
  '\n',
);

function buttonTagFor(source: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`>\\s*${escaped}`).exec(source);
  assert.ok(match, `label tombol "${label}" harus ada sebagai teks tombol`);
  const start = source.lastIndexOf('<button', match.index);
  assert.ok(start >= 0, `tombol "${label}" harus berada dalam <button>`);
  return source.slice(start, match.index + 1);
}

test('halaman Next HR memuat seluruh koleksi snapshot HR yang dipakai form parity', () => {
  for (const field of [
    'employees: EmployeeRecord[];',
    'attendanceEvents: AttendanceEventRecord[];',
    'attendanceAdjustments: AttendanceAdjustmentRecord[];',
    'leaveRequests: LeaveRequestRecord[];',
    'leaveBalances: LeaveBalanceSummary[];',
    'workSchedules: EmployeeWorkScheduleRecord[];',
    'overtimeRequests: OvertimeRequestRecord[];',
    'payrollAdjustments: PayrollAdjustmentRecord[];',
    'salaryRevisions: SalaryRevisionRecord[];',
    'payrollPeriods: PayrollPeriodRecord[];',
  ]) {
    assert.ok(
      nextPage.includes(`  ${field}`),
      `HrSnapshot halaman Next wajib memuat ${field}`,
    );
  }
  assert.match(
    nextPage,
    /const periodAdjustments = \(data\?\.payrollAdjustments \?\? \[\]\)\.filter\(\(a\) => a\.period_key === periodKey\);/,
    'daftar penyesuaian payroll Next harus difilter sesuai periode terpilih',
  );
  assert.match(nextPage, /const salaryRevisions = data\?\.salaryRevisions \?\? \[\];/);
});

test('halaman Next HR menyediakan form & aksi cuti, koreksi absensi, jadwal khusus, revisi gaji, penyesuaian payroll, dan reopen', () => {
  // Cuti: saldo, pengajuan, keputusan
  assert.match(nextPage, /Cuti &amp; Saldo Cuti Tahunan/);
  assert.match(nextPage, /Saldo Cuti Tahunan \{new Date\(\)\.getFullYear\(\)\}/);
  assert.match(nextPage, /\(data\?\.leaveBalances \?\? \[\]\)\.map\(\(b\) => \(/);
  assert.match(nextPage, /\{b\.remainingDays\}/);
  assert.match(nextPage, /kind: 'leave_balance',\s+employeeId: lvBalanceEmpId,/);
  assert.match(nextPage, /entitlementDays: Math\.max\(0, Number\.parseInt\(lvEntitlement, 10\) \|\| 0\)/);
  assert.match(nextPage, /carryoverDays: Math\.max\(0, Number\.parseInt\(lvCarryover, 10\) \|\| 0\)/);
  assert.match(nextPage, /kind: 'leave_request',\s+employeeId: lvEmpId,\s+leaveType: lvType,/);
  assert.match(nextPage, /startDate: lvStart,/);
  assert.match(nextPage, /endDate: lvEnd,/);
  assert.match(nextPage, /days: Math\.max\(1, Number\.parseInt\(lvDays, 10\) \|\| 1\)/);
  assert.match(nextPage, /kind: 'leave_decision', id: lv\.id, decision: 'APPROVED'/);
  assert.match(nextPage, /kind: 'leave_decision', id: lv\.id, decision: 'REJECTED'/);
  assert.equal(
    nextPage.split("note: lvDecisionNotes[lv.id] ?? ''").length - 1,
    2,
    'catatan keputusan cuti harus dikirim untuk approve dan reject',
  );
  assert.match(nextPage, /lv\.start_date\} s\/d \{lv\.end_date\} \(\{lv\.days\} hari\)/);
  assert.match(nextPage, /lv\.status === 'pending' \?/, 'tombol keputusan cuti hanya untuk status pending');
  assert.match(nextPage, /Simpan Saldo/);
  assert.match(nextPage, /Ajukan Cuti/);
  assert.match(
    nextPage,
    /maxLength=\{200\}\s+aria-label=\{`Catatan keputusan cuti/,
    'catatan keputusan cuti dibatasi 200 karakter sesuai schema aksi',
  );

  // Koreksi absensi + event lengkap (istirahat)
  assert.match(nextPage, /Catat Event &amp; Koreksi Absensi/);
  assert.match(nextPage, /kind: 'attendance'/);
  assert.match(nextPage, /kind: 'attendance', employeeId: attEmpId, eventType: attEventType, note: attNote/);
  assert.match(
    nextPage,
    /kind: 'attendance_adjustment',\s+employeeId: attEmpId,\s+eventType: attEventType,\s+adjustedEventAt: parsed\.toISOString\(\),\s+reason: adjReason,/,
  );
  assert.match(nextPage, /minLength=\{5\} maxLength=\{300\} aria-label="Alasan koreksi absensi"/);
  assert.match(
    nextPage,
    /kind: 'attendance_adjustment_decision', id: adj\.id, decision: 'APPROVED'/,
  );
  assert.match(
    nextPage,
    /kind: 'attendance_adjustment_decision', id: adj\.id, decision: 'REJECTED'/,
  );
  assert.match(nextPage, /adj\.status === 'pending' \?/, 'tombol keputusan koreksi hanya untuk status pending');
  assert.match(nextPage, /\{adj\.reason\}/, 'alasan koreksi ditampilkan di daftar');
  assert.match(nextPage, /<option value="break_start">Mulai istirahat<\/option>/);
  assert.match(nextPage, /<option value="break_end">Selesai istirahat<\/option>/);
  assert.match(nextPage, /Catat Kehadiran/);
  assert.match(nextPage, /Ajukan Koreksi/);

  // Jadwal khusus per karyawan
  assert.match(nextPage, /Jadwal Kerja Khusus per Karyawan/);
  assert.match(nextPage, /const wsOverrideFor = \(id: string\) => \(data\?\.workSchedules \?\? \[\]\)\.find\(\(w\) => w\.employee_id === id\);/);
  assert.match(nextPage, /kind: 'employee_schedule',\s+employeeId: wsEmpId,\s+shiftStartTime: wsStart,\s+shiftEndTime: wsEnd,/);
  assert.match(nextPage, /breakDurationMinutes: Math\.max\(0, Number\.parseInt\(wsBreak, 10\) \|\| 0\)/);
  assert.match(nextPage, /lateToleranceMinutes: Math\.max\(0, Number\.parseInt\(wsTol, 10\) \|\| 0\)/);
  assert.match(nextPage, /kind: 'employee_schedule_clear', employeeId: wsEmpId/);
  assert.match(nextPage, /fillWsFromEmployee\(e\.target\.value\)/, 'memilih karyawan mengisi form jadwal dari override/global');
  assert.match(nextPage, /Simpan Jadwal Khusus/);
  assert.match(nextPage, /Pakai Jadwal Global/);

  // Revisi gaji
  assert.match(nextPage, /Revisi Gaji Karyawan/);
  assert.match(nextPage, /kind: 'salary_revision',\s+employeeId: srEmpId,\s+effectiveDate: srEffectiveDate,/);
  assert.match(nextPage, /basicSalary: Number\.parseInt\(digitsOnly\(srBasic\), 10\) \|\| 0/);
  assert.match(nextPage, /fixedAllowances: Number\.parseInt\(digitsOnly\(srFixed\), 10\) \|\| 0/);
  assert.match(nextPage, /nonFixedAllowances: Number\.parseInt\(digitsOnly\(srNonFixed\), 10\) \|\| 0/);
  assert.match(nextPage, /kind: 'salary_revision_clear', id: r\.id/);
  assert.match(nextPage, /fillSalaryFromEmployee\(e\.target\.value\)/, 'memilih karyawan mengisi gaji dari revisi efektif/master');
  assert.match(nextPage, /salaryRevisions\.map\(\(r\) => \(/);
  assert.match(nextPage, /Simpan Revisi Gaji/);
  assert.match(nextPage, /aria-label=\{`Hapus revisi gaji/);

  // Penyesuaian payroll + reopen
  assert.match(nextPage, /Penyesuaian Payroll per Karyawan/);
  assert.match(
    nextPage,
    /kind: 'payroll_adjustment',\s+employeeId: paEmpId,\s+periodKey,\s+adjustmentKind: paKind,\s+amount: Number\(paAmount\),\s+note: paNote,/,
  );
  assert.match(nextPage, /kind: 'payroll_adjustment_clear', id: a\.id/);
  assert.match(nextPage, /periodAdjustments\.map\(\(a\) => \(/);
  assert.match(nextPage, /Simpan Penyesuaian/);
  assert.match(nextPage, /Daftar Penyesuaian Periode \{periodKey\}/);
  assert.match(nextPage, /Reopen Beralasan/);
  assert.match(nextPage, /targetStatus: 'REOPENED_WITH_APPROVAL', reason: reopenReason/);
  assert.match(nextPage, /Alasan reopen periode/);
});

test('tombol & kontrol form parity Next HR memenuhi target sentuh dan grid tidak overflow di 320px', () => {
  assert.doesNotMatch(nextPage, /\bmin-h-9\b/, 'tidak boleh ada kontrol min-h-9 (36px)');
  assert.doesNotMatch(nextPage, /\bmin-h-10\b/, 'tidak boleh ada kontrol min-h-10 (40px)');
  for (const label of [
    'Simpan Karyawan',
    'Clock-in',
    'Clock-out',
    'Simpan Revisi Gaji',
    'Catat Kehadiran',
    'Ajukan Koreksi',
    'Simpan Jadwal Khusus',
    'Pakai Jadwal Global',
    'Approve',
    'Hitung Preview',
    'Reopen Beralasan',
    'Simpan Penyesuaian',
    'Simpan Saldo',
    'Ajukan Cuti',
  ]) {
    assert.match(buttonTagFor(nextPage, label), /min-h-11/, `tombol ${label} minimal 44px`);
  }
  const setujuiCount = nextPage.split('Setujui').length - 1;
  const tolakCount = nextPage.split('Tolak').length - 1;
  assert.ok(setujuiCount >= 2 && tolakCount >= 2, 'harus ada tombol Setujui/Tolak untuk cuti dan koreksi absensi');
  assert.match(
    nextPage,
    /inline-flex min-h-11 cursor-pointer items-center rounded-\[4px\] border border-\[var\(--v2-success-border\)\][^>]*>\s*Setujui/,
    'tombol Setujui minimal 44px',
  );
  assert.match(
    nextPage,
    /inline-flex min-h-11 cursor-pointer items-center rounded-\[4px\] border border-\[var\(--v2-danger-border\)\][^>]*>\s*Tolak/,
    'tombol Tolak minimal 44px',
  );
  assert.doesNotMatch(
    nextPage,
    /<(?:form|div)[^>]*className="grid (?:gap|border)/,
    'setiap grid form/div wajib memakai grid-cols-1 di layar sempit',
  );
});

test('aksi Next mendukung leave_request, attendance_adjustment, dan event istirahat dengan hr:manage', () => {
  assert.match(
    actions,
    /const attendanceEventTypeEnum = z\.enum\(\['clock_in', 'clock_out', 'break_start', 'break_end'\]\);/,
  );
  assert.match(actions, /kind: z\.literal\('attendance_adjustment'\)/);
  assert.match(actions, /kind: z\.literal\('leave_request'\)/);
  assert.match(actions, /adjustedEventAt: adjustedEventAtSchema/);
  assert.match(actions, /reason: z\.string\(\)\.trim\(\)\.min\(5\)\.max\(300\)/);
  assert.match(actions, /leaveType: z\.enum\(\['annual', 'sick', 'permit', 'unpaid'\]\)/);
  assert.match(actions, /days: z\.number\(\)\.int\(\)\.min\(1\)\.max\(90\)/);
  assert.match(actions, /refine\(\(value\) => Number\.isFinite\(Date\.parse\(value\)\)/);

  const adjStart = actions.indexOf("body.kind === 'attendance_adjustment'");
  const adjEnd = actions.indexOf("body.kind === 'employee_schedule'", adjStart);
  assert.ok(adjStart > 0 && adjEnd > adjStart, 'blok koreksi absensi Next ditemukan');
  const adjBlock = actions.slice(adjStart, adjEnd);
  assert.match(adjBlock, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
  assert.match(adjBlock, /opsRepo\.decideAttendanceAdjustment\(\{ id: body\.id, decision: body\.decision, actor: auth\.actor \}\)/);
  assert.match(adjBlock, /opsRepo\.requestAttendanceAdjustment\(/);
  assert.match(adjBlock, /employeeId: body\.employeeId/);
  assert.match(adjBlock, /originalEventId: body\.originalEventId \?\? null/);
  assert.match(adjBlock, /eventType: body\.eventType/);
  assert.match(adjBlock, /adjustedEventAt: body\.adjustedEventAt/);
  assert.match(adjBlock, /reason: body\.reason/);
  assert.match(adjBlock, /\{ status: 201 \}/);

  const leaveStart = actions.indexOf("body.kind === 'leave_request'");
  const leaveEnd = actions.indexOf("body.kind === 'overtime_decision'", leaveStart);
  assert.ok(leaveStart > 0 && leaveEnd > leaveStart, 'blok cuti Next ditemukan');
  const leaveBlock = actions.slice(leaveStart, leaveEnd);
  assert.match(leaveBlock, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
  assert.match(leaveBlock, /opsRepo\.createLeaveRequest\(/);
  assert.match(leaveBlock, /leaveType: body\.leaveType/);
  assert.match(leaveBlock, /startDate: body\.startDate/);
  assert.match(leaveBlock, /endDate: body\.endDate/);
  assert.match(leaveBlock, /days: body\.days/);
  assert.match(leaveBlock, /reason: body\.reason/);
  assert.match(leaveBlock, /\{ status: 201 \}/);
  assert.match(
    leaveBlock,
    /opsRepo\.decideLeaveRequest\(\{\s+id: body\.id,\s+decision: body\.decision,\s+note: body\.note,\s+actor: auth\.actor,\s+\}\)/,
  );
  assert.match(
    leaveBlock,
    /opsRepo\.upsertLeaveBalance\(\{\s+employeeId: body\.employeeId,\s+year: body\.year,\s+entitlementDays: body\.entitlementDays,\s+carryoverDays: body\.carryoverDays,\s+note: body\.note,/,
  );

  const attStart = actions.indexOf("if (body.kind === 'attendance')", leaveEnd);
  assert.ok(attStart > 0, 'handler event absensi Next ditemukan');
  const attBlock = actions.slice(Math.max(0, attStart - 200));
  assert.match(attBlock, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
  assert.match(attBlock, /opsRepo\.recordAttendance\(/);
  assert.match(attBlock, /eventType: body\.eventType/);
  assert.match(attBlock, /note: body\.note/);
});
