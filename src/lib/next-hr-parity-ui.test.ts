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
  assert.match(nextPage, /kind: 'leave_balance'/);
  assert.match(nextPage, /kind: 'leave_request'/);
  assert.match(nextPage, /leaveType: lvType/);
  assert.match(nextPage, /kind: 'leave_decision'/);
  assert.match(nextPage, /decision: 'APPROVED'/);
  assert.match(nextPage, /decision: 'REJECTED'/);
  assert.match(nextPage, /note: lvDecisionNotes\[lv\.id\] \?\? ''/);
  assert.match(nextPage, /Simpan Saldo/);
  assert.match(nextPage, /Ajukan Cuti/);

  // Koreksi absensi + event lengkap (istirahat)
  assert.match(nextPage, /Catat Event &amp; Koreksi Absensi/);
  assert.match(nextPage, /kind: 'attendance'/);
  assert.match(nextPage, /kind: 'attendance_adjustment'/);
  assert.match(nextPage, /kind: 'attendance_adjustment_decision'/);
  assert.match(nextPage, /eventType: attEventType/);
  assert.match(nextPage, /<option value="break_start">Mulai istirahat<\/option>/);
  assert.match(nextPage, /<option value="break_end">Selesai istirahat<\/option>/);
  assert.match(nextPage, /Catat Kehadiran/);
  assert.match(nextPage, /Ajukan Koreksi/);

  // Jadwal khusus per karyawan
  assert.match(nextPage, /Jadwal Kerja Khusus per Karyawan/);
  assert.match(nextPage, /kind: 'employee_schedule'/);
  assert.match(nextPage, /kind: 'employee_schedule_clear'/);
  assert.match(nextPage, /Simpan Jadwal Khusus/);
  assert.match(nextPage, /Pakai Jadwal Global/);

  // Revisi gaji
  assert.match(nextPage, /Revisi Gaji Karyawan/);
  assert.match(nextPage, /kind: 'salary_revision'/);
  assert.match(nextPage, /kind: 'salary_revision_clear'/);
  assert.match(nextPage, /Simpan Revisi Gaji/);
  assert.match(nextPage, /aria-label=\{`Hapus revisi gaji/);

  // Penyesuaian payroll + reopen
  assert.match(nextPage, /Penyesuaian Payroll per Karyawan/);
  assert.match(nextPage, /kind: 'payroll_adjustment'/);
  assert.match(nextPage, /kind: 'payroll_adjustment_clear'/);
  assert.match(nextPage, /adjustmentKind: paKind/);
  assert.match(nextPage, /Simpan Penyesuaian/);
  assert.match(nextPage, /Daftar Penyesuaian Periode \{periodKey\}/);
  assert.match(nextPage, /Reopen Beralasan/);
  assert.match(nextPage, /targetStatus: 'REOPENED_WITH_APPROVAL'/);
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
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--success\)\]\/40[^>]*>\s*Setujui/,
    'tombol Setujui minimal 44px',
  );
  assert.match(
    nextPage,
    /inline-flex min-h-11 cursor-pointer items-center rounded-md border border-\[var\(--danger\)\]\/40[^>]*>\s*Tolak/,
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
  assert.match(adjBlock, /opsRepo\.decideAttendanceAdjustment\(/);
  assert.match(adjBlock, /opsRepo\.requestAttendanceAdjustment\(/);
  assert.match(adjBlock, /originalEventId: body\.originalEventId \?\? null/);
  assert.match(adjBlock, /eventType: body\.eventType/);
  assert.match(adjBlock, /adjustedEventAt: body\.adjustedEventAt/);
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
  assert.match(leaveBlock, /opsRepo\.decideLeaveRequest\(/);
  assert.match(leaveBlock, /opsRepo\.upsertLeaveBalance\(/);

  const attStart = actions.indexOf("if (body.kind === 'attendance')", leaveEnd);
  assert.ok(attStart > 0, 'handler event absensi Next ditemukan');
  const attBlock = actions.slice(Math.max(0, attStart - 200));
  assert.match(attBlock, /authorizeNextAdmin\(req, \['hr:manage'\]\)/);
  assert.match(attBlock, /opsRepo\.recordAttendance\(/);
  assert.match(attBlock, /eventType: body\.eventType/);
  assert.match(attBlock, /note: body\.note/);
});
