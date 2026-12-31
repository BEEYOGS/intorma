'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, RefreshCw, Users } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { DatePicker, DateTimePicker } from '../../../src/components/ui/DatePicker';
import { TimePicker } from '../../../src/components/ui/TimePicker';
import { MonthPicker } from '../../../src/components/ui/MonthPicker';
import { digitsOnly, formatIdInput, rupiah, tanggalJam } from '../../../src/lib/format';
import type {
  AttendanceAdjustmentRecord,
  AttendanceEventRecord,
  EmployeeRecord,
  EmployeeWorkScheduleRecord,
  LeaveBalanceSummary,
  LeaveRequestRecord,
  OvertimeRequestRecord,
  PayrollAdjustmentKind,
  PayrollAdjustmentRecord,
  PayrollPeriodRecord,
  SalaryRevisionRecord,
} from '../../../server/lib/ops-store';

interface HrSnapshot {
  employees: EmployeeRecord[];
  attendanceEvents: AttendanceEventRecord[];
  attendanceAdjustments: AttendanceAdjustmentRecord[];
  leaveRequests: LeaveRequestRecord[];
  leaveBalances: LeaveBalanceSummary[];
  workSchedules: EmployeeWorkScheduleRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  payrollAdjustments: PayrollAdjustmentRecord[];
  salaryRevisions: SalaryRevisionRecord[];
  payrollPeriods: PayrollPeriodRecord[];
}

const ATT_EVENT_LABEL: Record<string, string> = {
  clock_in: 'Masuk kerja',
  break_start: 'Mulai istirahat',
  break_end: 'Selesai istirahat',
  clock_out: 'Pulang kerja',
};

const LEAVE_TYPE_LABEL: Record<string, string> = {
  annual: 'Cuti tahunan',
  sick: 'Sakit',
  permit: 'Izin',
  unpaid: 'Cuti di luar tanggungan',
};

const PAYROLL_ADJUSTMENT_KINDS: readonly PayrollAdjustmentKind[] = [
  'bonus',
  'commission',
  'other_earning',
  'adjustment_earning',
  'bpjs_employee',
  'tax',
  'loan_repayment',
  'other_deduction',
  'bpjs_employer',
  'other_employer_cost',
];

const PAYROLL_ADJUSTMENT_LABEL: Record<PayrollAdjustmentKind, string> = {
  bonus: 'Bonus',
  commission: 'Komisi',
  other_earning: 'Pendapatan lain',
  adjustment_earning: 'Penyesuaian pendapatan',
  bpjs_employee: 'BPJS potongan pekerja',
  tax: 'PPh 21 potongan pajak',
  loan_repayment: 'Cicilan kasbon',
  other_deduction: 'Potongan lain',
  bpjs_employer: 'BPJS beban pemberi kerja',
  other_employer_cost: 'Beban pemberi kerja lain',
};

const DEFAULT_SHIFT = { start: '08:00', end: '17:00', breakMinutes: '90', tolerance: '10' };

export default function AdminHrPage() {
  const [data, setData] = useState<HrSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [periodKey, setPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [reopenReason, setReopenReason] = useState('');

  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [regencyCode, setRegencyCode] = useState('6172');
  const [grade, setGrade] = useState<'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6'>('G1');
  const [empType, setEmpType] = useState<'PKWTT' | 'PKWT' | 'DAILY' | 'APPRENTICESHIP'>('PKWTT');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [basicSalary, setBasicSalary] = useState('3563682');
  const [fixedAllow, setFixedAllow] = useState('0');
  const [nonFixedAllow, setNonFixedAllow] = useState('0');
  const [probation, setProbation] = useState(false);

  // Absensi & jadwal kerja khusus per karyawan
  const [attEmpId, setAttEmpId] = useState('');
  const [attEventType, setAttEventType] = useState<'clock_in' | 'clock_out' | 'break_start' | 'break_end'>('clock_in');
  const [attNote, setAttNote] = useState('');
  const [adjTime, setAdjTime] = useState(() => `${new Date().toISOString().slice(0, 10)}T08:00`);
  const [adjReason, setAdjReason] = useState('');
  const [wsEmpId, setWsEmpId] = useState('');
  const [wsStart, setWsStart] = useState(DEFAULT_SHIFT.start);
  const [wsEnd, setWsEnd] = useState(DEFAULT_SHIFT.end);
  const [wsBreak, setWsBreak] = useState(DEFAULT_SHIFT.breakMinutes);
  const [wsTol, setWsTol] = useState(DEFAULT_SHIFT.tolerance);

  // Lembur
  const [otEmpId, setOtEmpId] = useState('');
  const [otHours, setOtHours] = useState('1');
  const [otReason, setOtReason] = useState('');
  const [otConsent, setOtConsent] = useState(true);

  // Cuti & saldo cuti tahunan
  const [lvEmpId, setLvEmpId] = useState('');
  const [lvType, setLvType] = useState<'annual' | 'sick' | 'permit' | 'unpaid'>('annual');
  const [lvStart, setLvStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [lvEnd, setLvEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [lvDays, setLvDays] = useState('1');
  const [lvReason, setLvReason] = useState('');
  const [lvDecisionNotes, setLvDecisionNotes] = useState<Record<string, string>>({});
  const [lvBalanceEmpId, setLvBalanceEmpId] = useState('');
  const [lvBalanceYear, setLvBalanceYear] = useState(() => String(new Date().getFullYear()));
  const [lvEntitlement, setLvEntitlement] = useState('12');
  const [lvCarryover, setLvCarryover] = useState('0');
  const [lvBalanceNote, setLvBalanceNote] = useState('');

  // Revisi gaji berkala
  const [srEmpId, setSrEmpId] = useState('');
  const [srEffectiveDate, setSrEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [srBasic, setSrBasic] = useState('');
  const [srFixed, setSrFixed] = useState('');
  const [srNonFixed, setSrNonFixed] = useState('');
  const [srReason, setSrReason] = useState('');

  // Penyesuaian payroll per karyawan & periode
  const [paEmpId, setPaEmpId] = useState('');
  const [paKind, setPaKind] = useState<PayrollAdjustmentKind>('bonus');
  const [paAmount, setPaAmount] = useState('');
  const [paNote, setPaNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/ops/hr', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as Partial<HrSnapshot> & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat data HR (${res.status}).`);
      const employees = Array.isArray(json.employees) ? json.employees : [];
      const snapshot: HrSnapshot = {
        employees,
        attendanceEvents: Array.isArray(json.attendanceEvents) ? json.attendanceEvents : [],
        attendanceAdjustments: Array.isArray(json.attendanceAdjustments) ? json.attendanceAdjustments : [],
        leaveRequests: Array.isArray(json.leaveRequests) ? json.leaveRequests : [],
        leaveBalances: Array.isArray(json.leaveBalances) ? json.leaveBalances : [],
        workSchedules: Array.isArray(json.workSchedules) ? json.workSchedules : [],
        overtimeRequests: Array.isArray(json.overtimeRequests) ? json.overtimeRequests : [],
        payrollAdjustments: Array.isArray(json.payrollAdjustments) ? json.payrollAdjustments : [],
        salaryRevisions: Array.isArray(json.salaryRevisions) ? json.salaryRevisions : [],
        payrollPeriods: Array.isArray(json.payrollPeriods) ? json.payrollPeriods : [],
      };
      setData(snapshot);
      const first = employees[0];
      if (first) {
        const firstId = first.id;
        setAttEmpId((v) => v || firstId);
        setWsEmpId((v) => v || firstId);
        setOtEmpId((v) => v || firstId);
        setLvEmpId((v) => v || firstId);
        setLvBalanceEmpId((v) => v || firstId);
        setPaEmpId((v) => v || firstId);
        setSrEmpId((v) => v || firstId);
        setSrBasic((v) => v || String(first.basic_salary));
        setSrFixed((v) => v || String(first.fixed_allowances ?? 0));
        setSrNonFixed((v) => v || String(first.non_fixed_allowances ?? 0));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat HR.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const postHrAction = async (payload: Record<string, unknown>, okMsg: string, onOk?: () => void) => {
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/ops/hr/actions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menjalankan aksi HR.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Aksi HR gagal.');
      }
      setNotice(okMsg);
      onOk?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan aksi HR.');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/ops/hr', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({
          employee_code: empCode,
          full_name: fullName,
          regency_code: regencyCode,
          job_grade: grade,
          employment_type: empType,
          employment_start_date: startDate,
          has_probation_flag: probation,
          probation_months: probation ? 3 : 0,
          basic_salary: Number.parseInt(digitsOnly(basicSalary), 10) || 0,
          fixed_allowances: Number.parseInt(digitsOnly(fixedAllow), 10) || 0,
          non_fixed_allowances: Number.parseInt(digitsOnly(nonFixedAllow), 10) || 0,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menambah karyawan.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal menambah karyawan.');
      }
      setNotice(`Karyawan ${fullName} tersimpan.`);
      setEmpCode('');
      setFullName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah karyawan.');
    }
  };

  const empName = (id: string) => {
    const found = data?.employees.find((e) => e.id === id);
    return found ? `${found.employee_code} — ${found.full_name}` : id;
  };

  const wsOverrideFor = (id: string) => (data?.workSchedules ?? []).find((w) => w.employee_id === id);
  const salaryRevisions = data?.salaryRevisions ?? [];
  const periodAdjustments = (data?.payrollAdjustments ?? []).filter((a) => a.period_key === periodKey);

  const fillSalaryFromEmployee = (id: string) => {
    const emp = data?.employees.find((e) => e.id === id);
    const today = new Date().toISOString().slice(0, 10);
    const rev = salaryRevisions
      .filter((r) => r.employee_id === id && r.effective_date <= today)
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0];
    if (rev) {
      setSrBasic(String(rev.basic_salary));
      setSrFixed(String(rev.fixed_allowances));
      setSrNonFixed(String(rev.non_fixed_allowances));
    } else if (emp) {
      setSrBasic(String(emp.basic_salary));
      setSrFixed(String(emp.fixed_allowances ?? 0));
      setSrNonFixed(String(emp.non_fixed_allowances ?? 0));
    }
  };

  const fillWsFromEmployee = (id: string) => {
    const row = wsOverrideFor(id);
    if (row) {
      setWsStart(row.shift_start_time);
      setWsEnd(row.shift_end_time);
      setWsBreak(String(row.break_duration_minutes));
      setWsTol(String(row.late_tolerance_minutes));
    } else {
      setWsStart(DEFAULT_SHIFT.start);
      setWsEnd(DEFAULT_SHIFT.end);
      setWsBreak(DEFAULT_SHIFT.breakMinutes);
      setWsTol(DEFAULT_SHIFT.tolerance);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsEmpId) return;
    await postHrAction(
      {
        kind: 'employee_schedule',
        employeeId: wsEmpId,
        shiftStartTime: wsStart,
        shiftEndTime: wsEnd,
        breakDurationMinutes: Math.max(0, Number.parseInt(wsBreak, 10) || 0),
        lateToleranceMinutes: Math.max(0, Number.parseInt(wsTol, 10) || 0),
      },
      `Jadwal khusus ${empName(wsEmpId)} disimpan.`,
    );
  };

  const handleClearSchedule = async () => {
    if (!wsEmpId) return;
    await postHrAction(
      { kind: 'employee_schedule_clear', employeeId: wsEmpId },
      `Jadwal khusus ${empName(wsEmpId)} dihapus — kembali ke jadwal global.`,
      () => {
        setWsStart(DEFAULT_SHIFT.start);
        setWsEnd(DEFAULT_SHIFT.end);
        setWsBreak(DEFAULT_SHIFT.breakMinutes);
        setWsTol(DEFAULT_SHIFT.tolerance);
      },
    );
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attEmpId) return;
    await postHrAction(
      { kind: 'attendance', employeeId: attEmpId, eventType: attEventType, note: attNote },
      `Event ${ATT_EVENT_LABEL[attEventType] ?? attEventType} tercatat.`,
      () => setAttNote(''),
    );
  };

  const handleRequestAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(adjTime);
    if (Number.isNaN(parsed.getTime())) {
      setError('Waktu koreksi absensi tidak valid.');
      return;
    }
    await postHrAction(
      {
        kind: 'attendance_adjustment',
        employeeId: attEmpId,
        eventType: attEventType,
        adjustedEventAt: parsed.toISOString(),
        reason: adjReason,
      },
      'Pengajuan koreksi absensi tersimpan (data asli tidak diubah).',
      () => setAdjReason(''),
    );
  };

  const handleLeaveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lvBalanceEmpId) return;
    await postHrAction(
      {
        kind: 'leave_balance',
        employeeId: lvBalanceEmpId,
        year: Number.parseInt(lvBalanceYear, 10) || new Date().getFullYear(),
        entitlementDays: Math.max(0, Number.parseInt(lvEntitlement, 10) || 0),
        carryoverDays: Math.max(0, Number.parseInt(lvCarryover, 10) || 0),
        note: lvBalanceNote,
      },
      'Saldo cuti tahunan diperbarui.',
      () => setLvBalanceNote(''),
    );
  };

  const handleLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lvEmpId) return;
    await postHrAction(
      {
        kind: 'leave_request',
        employeeId: lvEmpId,
        leaveType: lvType,
        startDate: lvStart,
        endDate: lvEnd,
        days: Math.max(1, Number.parseInt(lvDays, 10) || 1),
        reason: lvReason,
      },
      'Pengajuan cuti tercatat.',
      () => setLvReason(''),
    );
  };

  const handleSalaryRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srEmpId) return;
    await postHrAction(
      {
        kind: 'salary_revision',
        employeeId: srEmpId,
        effectiveDate: srEffectiveDate,
        basicSalary: Number.parseInt(digitsOnly(srBasic), 10) || 0,
        fixedAllowances: Number.parseInt(digitsOnly(srFixed), 10) || 0,
        nonFixedAllowances: Number.parseInt(digitsOnly(srNonFixed), 10) || 0,
        reason: srReason,
      },
      `Revisi gaji ${empName(srEmpId)} efektif ${srEffectiveDate} disimpan.`,
      () => setSrReason(''),
    );
  };

  const handlePayrollAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paEmpId) return;
    await postHrAction(
      {
        kind: 'payroll_adjustment',
        employeeId: paEmpId,
        periodKey,
        adjustmentKind: paKind,
        amount: Number(paAmount),
        note: paNote,
      },
      `Penyesuaian ${PAYROLL_ADJUSTMENT_LABEL[paKind]} untuk ${empName(paEmpId)} periode ${periodKey} disimpan.`,
      () => {
        setPaAmount('');
        setPaNote('');
      },
    );
  };

  return (
    <NextAdminShell title="HR & Payroll">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Users className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              HR, Absensi &amp; Preview Payroll
            </h1>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Absensi append-only, validasi PKWT/PKWTT/UMK, lembur berpersetujuan pekerja, dan kunci periode payroll.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--v2-border-muted)] px-3.5 text-xs font-medium hover:bg-[var(--v2-row-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
          >
            <span>{error}</span>
            {unauthorized && (
              <Link
                href="/admin/login"
                className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
              >
                Masuk Admin
              </Link>
            )}
          </div>
        )}

        <section className="oc-card space-y-4 p-5">
          <h2 className="text-base font-semibold">Tambah Karyawan</h2>
          <form onSubmit={handleAddEmployee} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder="Kode (mis. EMP-01)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nama lengkap" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
            <Select aria-label="Lokasi UMK" value={regencyCode} onChange={(e) => setRegencyCode(e.target.value)}>
              <option value="6172">Kota Singkawang (6172)</option>
              <option value="6102">Kab. Mempawah (6102)</option>
              <option value="6171">Kota Pontianak (6171)</option>
              <option value="6104">Kab. Ketapang (6104)</option>
              <option value="6112">Kab. Kubu Raya (6112)</option>
              <option value="6101">Kab. Sambas (6101)</option>
            </Select>
            <Select aria-label="Jenis hubungan kerja" value={empType} onChange={(e) => setEmpType(e.target.value as typeof empType)}>
              <option value="PKWTT">PKWTT (Tetap)</option>
              <option value="PKWT">PKWT (Kontrak)</option>
              <option value="DAILY">Harian</option>
              <option value="APPRENTICESHIP">Pemagangan</option>
            </Select>
            <Select aria-label="Grade" value={grade} onChange={(e) => setGrade(e.target.value as typeof grade)}>
              {(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'] as const).map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </Select>
            <DatePicker aria-label="Tanggal mulai" value={startDate} clearable={false} onChange={setStartDate} />
            <input type="text" inputMode="numeric" aria-label="Gaji pokok" value={formatIdInput(basicSalary)} onChange={(e) => setBasicSalary(digitsOnly(e.target.value))} placeholder="Gaji pokok (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <input type="text" inputMode="numeric" aria-label="Tunjangan tetap" value={formatIdInput(fixedAllow)} onChange={(e) => setFixedAllow(digitsOnly(e.target.value))} placeholder="Tunj. tetap (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <input type="text" inputMode="numeric" aria-label="Tunjangan tidak tetap" value={formatIdInput(nonFixedAllow)} onChange={(e) => setNonFixedAllow(digitsOnly(e.target.value))} placeholder="Tunj. tidak tetap (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <label className="flex min-h-11 items-center gap-2 text-xs text-[var(--v2-text-muted)]">
              <input type="checkbox" checked={probation} onChange={(e) => setProbation(e.target.checked)} />
              Flag masa percobaan (PKWTT)
            </label>
            <button type="submit" className="min-h-11 cursor-pointer rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2 lg:col-span-2">
              Simpan Karyawan
            </button>
          </form>
        </section>

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-base font-semibold">Karyawan &amp; Absensi Cepat ({data?.employees.length ?? 0})</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)] font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-3 py-2.5">Kode</th>
                  <th className="px-3 py-2.5">Nama</th>
                  <th className="px-3 py-2.5">Status / Grade</th>
                  <th className="px-3 py-2.5">Gaji Tetap</th>
                  <th className="px-3 py-2.5">Absensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {(data?.employees ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[var(--v2-text-faint)]">Belum ada data karyawan.</td>
                  </tr>
                ) : (
                  (data?.employees ?? []).map((emp) => (
                    <tr key={emp.id}>
                      <td className="px-3 py-2 font-mono">{emp.employee_code}</td>
                      <td className="px-3 py-2 font-medium">{emp.full_name}</td>
                      <td className="px-3 py-2 font-mono text-[var(--v2-text-muted)]">{emp.employment_type} · {emp.job_grade} · {emp.regency_code}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{rupiah(emp.basic_salary + emp.fixed_allowances)}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => void postHrAction({ kind: 'attendance', employeeId: emp.id, eventType: 'clock_in' }, `Clock-in ${emp.full_name} tercatat.`)} className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-border-strong)] px-2.5 text-[11px] hover:bg-[var(--v2-row-hover)]">Clock-in</button>
                          <button type="button" onClick={() => void postHrAction({ kind: 'attendance', employeeId: emp.id, eventType: 'clock_out' }, `Clock-out ${emp.full_name} tercatat.`)} className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-border-muted)] px-2.5 text-[11px] hover:bg-[var(--v2-row-hover)]">Clock-out</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="oc-card space-y-3 p-5">
          <div>
            <h2 className="text-base font-semibold">Revisi Gaji Karyawan</h2>
            <p className="mt-1 text-[11px] text-[var(--v2-text-faint)]">
              Revisi berlaku pada preview payroll periode yang tanggal acuannya (tanggal 28) sudah melewati tanggal efektif. Data master karyawan tidak diubah otomatis.
            </p>
          </div>
          <form onSubmit={handleSalaryRevision} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              aria-label="Karyawan revisi gaji"
              className="min-w-0"
              value={srEmpId}
              onChange={(e) => {
                setSrEmpId(e.target.value);
                fillSalaryFromEmployee(e.target.value);
              }}
            >
              {(data?.employees ?? []).map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
              ))}
            </Select>
            <DatePicker aria-label="Tanggal efektif revisi gaji" value={srEffectiveDate} clearable={false} onChange={setSrEffectiveDate} />
            <input required aria-label="Gaji pokok revisi" type="text" inputMode="numeric" value={formatIdInput(srBasic)} onChange={(e) => setSrBasic(digitsOnly(e.target.value))} placeholder="Gaji pokok (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <input aria-label="Tunjangan tetap revisi" type="text" inputMode="numeric" value={formatIdInput(srFixed)} onChange={(e) => setSrFixed(digitsOnly(e.target.value))} placeholder="Tunjangan tetap (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <input aria-label="Tunjangan tidak tetap revisi" type="text" inputMode="numeric" value={formatIdInput(srNonFixed)} onChange={(e) => setSrNonFixed(digitsOnly(e.target.value))} placeholder="Tunjangan tidak tetap (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
            <input aria-label="Alasan revisi gaji" maxLength={200} value={srReason} onChange={(e) => setSrReason(e.target.value)} placeholder="Alasan revisi (opsional)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs lg:col-span-2" />
            <button type="submit" disabled={!srEmpId || !srBasic} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">
              Simpan Revisi Gaji
            </button>
          </form>
          <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">Daftar Revisi Gaji</p>
              <span className="text-[11px] text-[var(--v2-text-faint)]">{salaryRevisions.length} baris</span>
            </div>
            {salaryRevisions.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-medium">{empName(r.employee_id)} · Efektif {r.effective_date}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--v2-text-faint)]">
                    Gaji pokok {rupiah(r.basic_salary)} · Tunjangan tetap {rupiah(r.fixed_allowances)} · Tunjangan tidak tetap {rupiah(r.non_fixed_allowances)}
                    {r.reason ? ` · ${r.reason}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Hapus revisi gaji ${r.effective_date} ${empName(r.employee_id)}`}
                  onClick={() => void postHrAction({ kind: 'salary_revision_clear', id: r.id }, `Revisi gaji efektif ${r.effective_date} dihapus.`)}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                >
                  Hapus
                </button>
              </div>
            ))}
            {salaryRevisions.length === 0 && (
              <p className="text-[11px] text-[var(--v2-text-faint)]">Belum ada revisi gaji. Preview payroll memakai gaji master karyawan.</p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="oc-card space-y-3 p-5">
            <h2 className="text-base font-semibold">Catat Event &amp; Koreksi Absensi</h2>
            <form onSubmit={handleRecordAttendance} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Select aria-label="Karyawan absensi" className="min-w-0" value={attEmpId} onChange={(e) => setAttEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <Select aria-label="Jenis event absensi" className="min-w-0" value={attEventType} onChange={(e) => setAttEventType(e.target.value as typeof attEventType)}>
                <option value="clock_in">Masuk kerja</option>
                <option value="break_start">Mulai istirahat</option>
                <option value="break_end">Selesai istirahat</option>
                <option value="clock_out">Pulang kerja</option>
              </Select>
              <input value={attNote} onChange={(e) => setAttNote(e.target.value)} maxLength={200} placeholder="Catatan (opsional)" aria-label="Catatan absensi" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs sm:col-span-2" />
              <button type="submit" disabled={!attEmpId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 sm:col-span-2">
                Catat Kehadiran
              </button>
            </form>
            <form onSubmit={handleRequestAdjustment} className="grid grid-cols-1 gap-2 border-t border-[var(--v2-border-muted)] pt-3 sm:grid-cols-2">
              <h3 className="text-xs font-semibold sm:col-span-2">Ajukan Koreksi Kehadiran</h3>
              <DateTimePicker aria-label="Waktu koreksi absensi" value={adjTime} onChange={setAdjTime} />
              <input required minLength={5} maxLength={300} aria-label="Alasan koreksi absensi" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Alasan koreksi (min 5 karakter)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
              <button type="submit" disabled={!attEmpId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-2">
                Ajukan Koreksi
              </button>
            </form>
          </section>

          <section className="oc-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Jadwal Kerja Khusus per Karyawan</h2>
              <span className="text-[11px] text-[var(--v2-text-faint)]">
                {wsEmpId && wsOverrideFor(wsEmpId)
                  ? `Jadwal khusus aktif: ${wsOverrideFor(wsEmpId)!.shift_start_time}–${wsOverrideFor(wsEmpId)!.shift_end_time} WIB`
                  : 'Belum ada jadwal khusus — memakai jadwal global'}
              </span>
            </div>
            <form onSubmit={handleSaveSchedule} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Select
                aria-label="Karyawan jadwal khusus"
                className="min-w-0 sm:col-span-2"
                value={wsEmpId}
                onChange={(e) => {
                  setWsEmpId(e.target.value);
                  fillWsFromEmployee(e.target.value);
                }}
              >
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Jam masuk (WIB)
                <TimePicker aria-label="Jam masuk jadwal khusus" value={wsStart} onChange={setWsStart} />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Jam pulang (WIB)
                <TimePicker aria-label="Jam pulang jadwal khusus" value={wsEnd} onChange={setWsEnd} />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Istirahat (menit)
                <input required aria-label="Istirahat jadwal khusus" type="number" min={0} max={240} value={wsBreak} onChange={(e) => setWsBreak(e.target.value)} className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Toleransi telat (mnt)
                <input required aria-label="Toleransi telat jadwal khusus" type="number" min={0} max={60} value={wsTol} onChange={(e) => setWsTol(e.target.value)} className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <button type="submit" disabled={!wsEmpId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 sm:col-span-2">
                Simpan Jadwal Khusus
              </button>
              <button type="button" disabled={!wsEmpId} onClick={() => void handleClearSchedule()} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-2">
                Pakai Jadwal Global
              </button>
            </form>
          </section>
        </div>

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-base font-semibold">Riwayat Event &amp; Koreksi</h2>
          <div className="space-y-2 text-xs">
            {(data?.attendanceEvents ?? []).slice(0, 15).map((ev) => (
              <div key={ev.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--v2-border-muted)] pt-2 font-mono">
                <span>{empName(ev.employee_id)} · {ATT_EVENT_LABEL[ev.event_type] ?? ev.event_type}</span>
                <span className="text-[var(--v2-text-faint)]">{tanggalJam(ev.event_at)}</span>
              </div>
            ))}
            {(data?.attendanceAdjustments ?? []).slice(0, 10).map((adj) => (
              <div key={adj.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-muted)] pt-2">
                <span className="min-w-0 text-[var(--v2-text-muted)]">
                  Koreksi <strong className="text-[var(--v2-text-base)]">{empName(adj.employee_id)}</strong> · {ATT_EVENT_LABEL[adj.event_type] ?? adj.event_type} @{' '}
                  <span className="font-mono">{tanggalJam(adj.adjusted_event_at)}</span> — {adj.reason}
                </span>
                {adj.status === 'pending' ? (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'attendance_adjustment_decision', id: adj.id, decision: 'APPROVED' }, 'Koreksi absensi disetujui dan dicatat sebagai event baru.')}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-success-border)] px-3 text-[11px] font-semibold text-[var(--v2-success-fg)]"
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'attendance_adjustment_decision', id: adj.id, decision: 'REJECTED' }, 'Koreksi absensi ditolak.')}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                    >
                      Tolak
                    </button>
                  </div>
                ) : (
                  <span className={'shrink-0 font-mono text-[10px] ' + (adj.status === 'approved' ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]')}>
                    {adj.status}
                  </span>
                )}
              </div>
            ))}
            {(data?.attendanceEvents?.length ?? 0) === 0 && (data?.attendanceAdjustments?.length ?? 0) === 0 && (
              <p className="text-[11px] text-[var(--v2-text-faint)]">Belum ada event atau koreksi absensi.</p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="oc-card space-y-3 p-5">
            <h2 className="text-base font-semibold">Ajukan &amp; Verifikasi Lembur</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Select aria-label="Pilih karyawan lembur" className="min-w-0" value={otEmpId} onChange={(e) => setOtEmpId(e.target.value)}>
                {(data?.employees ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.employee_code} — {e.full_name}</option>
                ))}
              </Select>
              <input type="number" min={0.5} step="0.5" value={otHours} onChange={(e) => setOtHours(e.target.value)} placeholder="Jam" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
              <input value={otReason} onChange={(e) => setOtReason(e.target.value)} placeholder="Alasan lembur" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs sm:col-span-2" />
              <label className="flex min-h-11 items-center gap-2 text-xs text-[var(--v2-text-muted)]">
                <input type="checkbox" checked={otConsent} onChange={(e) => setOtConsent(e.target.checked)} />
                Pekerja menyetujui lembur
              </label>
              <button
                type="button"
                disabled={!otEmpId || otReason.trim().length < 3}
                onClick={() => void postHrAction({
                  kind: 'overtime',
                  employeeId: otEmpId,
                  workDate: new Date().toISOString().slice(0, 10),
                  hours: Number(otHours) || 1,
                  reason: otReason,
                  workerConsented: otConsent,
                }, 'Pengajuan lembur dibuat.')}
                className="min-h-11 cursor-pointer rounded-[4px] border border-[var(--v2-border-strong)] px-3 text-xs font-medium disabled:opacity-50"
              >
                Buat Pengajuan
              </button>
            </div>
            <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-3">
              {(data?.overtimeRequests ?? []).slice(0, 6).map((ot) => (
                <div key={ot.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2.5 text-xs">
                  <span>{ot.work_date} · {ot.hours}j · <strong className="font-mono">{ot.status}</strong></span>
                  {ot.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'overtime_decision', id: ot.id, decision: 'APPROVED_AND_VERIFIED' }, 'Lembur disetujui.')}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
                    >
                      Approve
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="oc-card space-y-3 p-5">
            <h2 className="text-base font-semibold">Payroll Preview &amp; Kunci Periode</h2>
            <div className="flex flex-wrap gap-2">
              <MonthPicker aria-label="Periode payroll" value={periodKey} onChange={setPeriodKey} />
              <button
                type="button"
                onClick={() => void postHrAction({ kind: 'payroll_preview', periodKey }, `Preview payroll ${periodKey} diperbarui.`)}
                className="min-h-11 cursor-pointer rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]"
              >
                Hitung Preview
              </button>
              <button
                type="button"
                onClick={() => void postHrAction({ kind: 'payroll_status', periodKey, targetStatus: 'LOCKED' }, `Periode ${periodKey} dikunci.`)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--v2-border-strong)] px-3 text-xs font-medium"
              >
                <Lock className="size-3.5" aria-hidden="true" />
                Kunci
              </button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Alasan reopen periode terkunci (opsional audit)"
                aria-label="Alasan reopen periode"
                className="min-h-11 min-w-0 flex-1 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => void postHrAction({ kind: 'payroll_status', periodKey, targetStatus: 'REOPENED_WITH_APPROVAL', reason: reopenReason }, `Periode ${periodKey} dibuka ulang dengan persetujuan.`, () => setReopenReason(''))}
                className="min-h-11 cursor-pointer rounded-[4px] border border-[var(--v2-warning-border)] px-3 text-xs text-[var(--v2-warning-fg)]"
              >
                Reopen Beralasan
              </button>
            </div>
            <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-3">
              {(data?.payrollPeriods ?? []).map((p) => (
                <div key={p.period_key} className="space-y-1 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{p.period_key} · {p.status}</span>
                    <span className="font-mono tabular-nums text-[var(--v2-text-accent)]">THP {rupiah(p.total_take_home)}</span>
                  </div>
                  <p className="text-[11px] text-[var(--v2-text-faint)]">
                    Bruto {rupiah(p.total_gross ?? 0)} · Potongan {rupiah(p.total_deductions ?? 0)} · Beban {rupiah(p.total_employer_cost ?? 0)} · Update: {tanggalJam(p.updated_at)}
                  </p>
                  {(p.snapshot_json?.rows?.length ?? 0) > 0 && (
                    <details className="rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[11px] font-medium">
                        Rincian {p.snapshot_json.rows!.length} karyawan
                      </summary>
                      <ul className="mt-1 space-y-1 text-[11px]">
                        {p.snapshot_json.rows!.map((r) => (
                          <li key={r.employeeId} className="border-t border-[var(--v2-border-muted)] pt-1">
                            <div className="flex flex-wrap justify-between gap-2">
                              <span>{r.employeeCode} · {r.fullName}</span>
                              <span className="font-mono">
                                Bruto {rupiah(r.payroll.grossPay)} · Potongan {rupiah(r.payroll.employeeDeductions)} · THP {rupiah(r.payroll.takeHomePay)}
                              </span>
                            </div>
                            {r.attendanceSummary && (
                              <p className="mt-0.5 text-[11px] text-[var(--v2-text-faint)]">
                                Kehadiran: hadir {r.attendanceSummary.presentDays} hari · telat {r.attendanceSummary.lateDays} hari ({r.attendanceSummary.lateMinutes} mnt) · pulang awal {r.attendanceSummary.earlyLeaveDays} hari ({r.attendanceSummary.earlyLeaveMinutes} mnt) · kerja bersih {Math.floor(r.attendanceSummary.netWorkMinutes / 60)}j {r.attendanceSummary.netWorkMinutes % 60}m
                                {r.attendanceSummary.missingClockOutDays > 0 ? ` · ${r.attendanceSummary.missingClockOutDays} hari belum absen pulang` : ''}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {(p.snapshot_json.anomalies ?? []).length > 0 && (
                    <ul className="list-disc pl-4 text-[11px] text-[var(--v2-warning-fg)]">
                      {(p.snapshot_json.anomalies ?? []).map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handlePayrollAdjustment} className="grid grid-cols-1 gap-2.5 border-t border-[var(--v2-border-muted)] pt-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <h3 className="text-xs font-semibold">Penyesuaian Payroll per Karyawan</h3>
                <p className="mt-1 text-[11px] text-[var(--v2-text-faint)]">
                  Periode {periodKey}: bonus, komisi, pendapatan lain, potongan BPJS/pajak/kasbon, dan beban pemberi kerja. Simpan ulang kombinasi karyawan + jenis yang sama untuk mengubah nominal.
                </p>
              </div>
              <Select aria-label="Karyawan penyesuaian payroll" className="min-w-0" value={paEmpId} onChange={(e) => setPaEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <Select aria-label="Jenis penyesuaian payroll" className="min-w-0" value={paKind} onChange={(e) => setPaKind(e.target.value as PayrollAdjustmentKind)}>
                {PAYROLL_ADJUSTMENT_KINDS.map((k) => (
                  <option key={k} value={k}>{PAYROLL_ADJUSTMENT_LABEL[k]}</option>
                ))}
              </Select>
              <input required aria-label="Nominal penyesuaian payroll" type="text" inputMode="numeric" value={formatIdInput(paAmount)} onChange={(e) => setPaAmount(digitsOnly(e.target.value))} placeholder="Nominal (Rp)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs tabular-nums" />
              <input aria-label="Catatan penyesuaian payroll" maxLength={200} value={paNote} onChange={(e) => setPaNote(e.target.value)} placeholder="Catatan (opsional)" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
              <button type="submit" disabled={!paEmpId || !paAmount} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 sm:col-span-2">
                Simpan Penyesuaian
              </button>
            </form>
            <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Daftar Penyesuaian Periode {periodKey}</p>
                <span className="text-[11px] text-[var(--v2-text-faint)]">{periodAdjustments.length} baris</span>
              </div>
              {periodAdjustments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium">{empName(a.employee_id)} · {PAYROLL_ADJUSTMENT_LABEL[a.kind] ?? a.kind}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--v2-text-faint)]">
                      {a.note ? `${a.note} · ` : ''}Diperbarui {a.updated_by || 'admin'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono">{rupiah(a.amount)}</span>
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'payroll_adjustment_clear', id: a.id }, `Penyesuaian ${PAYROLL_ADJUSTMENT_LABEL[a.kind] ?? a.kind} dihapus.`)}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
              {periodAdjustments.length === 0 && (
                <p className="text-[11px] text-[var(--v2-text-faint)]">Belum ada penyesuaian untuk periode {periodKey}.</p>
              )}
            </div>
          </section>
        </div>

        <section className="oc-card space-y-4 p-5">
          <h2 className="text-base font-semibold">Cuti &amp; Saldo Cuti Tahunan</h2>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold">Saldo Cuti Tahunan {new Date().getFullYear()}</h3>
            <div className="flex flex-wrap gap-2 text-xs">
              {(data?.leaveBalances ?? []).map((b) => (
                <div key={b.employeeId} className="rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-1.5">
                  <strong>{empName(b.employeeId)}</strong> · sisa{' '}
                  <span className="font-mono font-semibold">{b.remainingDays}</span> hari
                  <span className="text-[var(--v2-text-faint)]"> (jatah {b.entitlementDays} + carryover {b.carryoverDays}, terpakai {b.usedDays})</span>
                </div>
              ))}
              {(data?.leaveBalances?.length ?? 0) === 0 && (
                <p className="text-[11px] text-[var(--v2-text-faint)]">Belum ada data saldo cuti karyawan.</p>
              )}
            </div>
            <form onSubmit={handleLeaveBalance} className="grid grid-cols-1 gap-2 border-t border-[var(--v2-border-muted)] pt-3 sm:grid-cols-2 lg:grid-cols-6">
              <Select aria-label="Karyawan saldo cuti" className="min-w-0" value={lvBalanceEmpId} onChange={(e) => setLvBalanceEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <input type="number" min={2000} max={2100} aria-label="Tahun saldo cuti" value={lvBalanceYear} onChange={(e) => setLvBalanceYear(e.target.value)} placeholder="Tahun" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs" />
              <input type="number" min={0} max={365} aria-label="Jatah cuti tahunan" value={lvEntitlement} onChange={(e) => setLvEntitlement(e.target.value)} placeholder="Jatah hari" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs" />
              <input type="number" min={0} max={365} aria-label="Carryover cuti" value={lvCarryover} onChange={(e) => setLvCarryover(e.target.value)} placeholder="Carryover" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-xs" />
              <input value={lvBalanceNote} onChange={(e) => setLvBalanceNote(e.target.value)} maxLength={200} placeholder="Catatan saldo (opsional)" aria-label="Catatan saldo cuti" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
              <button type="submit" disabled={!lvBalanceEmpId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50">
                Simpan Saldo
              </button>
            </form>
          </div>
          <div className="space-y-3 border-t border-[var(--v2-border-muted)] pt-3">
            <h3 className="text-xs font-semibold">Ajukan Cuti</h3>
            <form onSubmit={handleLeaveRequest} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <Select aria-label="Karyawan cuti" className="min-w-0" value={lvEmpId} onChange={(e) => setLvEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <Select aria-label="Tipe cuti" className="min-w-0" value={lvType} onChange={(e) => setLvType(e.target.value as typeof lvType)}>
                <option value="annual">Cuti tahunan</option>
                <option value="sick">Sakit</option>
                <option value="permit">Izin</option>
                <option value="unpaid">Cuti di luar tanggungan</option>
              </Select>
              <DatePicker aria-label="Tanggal mulai cuti" value={lvStart} clearable={false} onChange={setLvStart} />
              <DatePicker aria-label="Tanggal selesai cuti" value={lvEnd} clearable={false} onChange={setLvEnd} />
              <input type="number" min={1} max={90} aria-label="Jumlah hari cuti" value={lvDays} onChange={(e) => setLvDays(e.target.value)} placeholder="Hari" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs" />
              <input value={lvReason} onChange={(e) => setLvReason(e.target.value)} maxLength={300} placeholder="Alasan cuti" aria-label="Alasan cuti" className="min-h-11 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs sm:col-span-2 lg:col-span-3" />
              <button type="submit" disabled={!lvEmpId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 sm:col-span-2">
                Ajukan Cuti
              </button>
            </form>
          </div>
          <div className="space-y-2 border-t border-[var(--v2-border-muted)] pt-3 text-xs">
            {(data?.leaveRequests ?? []).map((lv) => (
              <div key={lv.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-muted)] pt-2 first:border-t-0 first:pt-0">
                <span className="min-w-0 text-[var(--v2-text-muted)]">
                  <strong className="text-[var(--v2-text-base)]">{empName(lv.employee_id)}</strong> · {LEAVE_TYPE_LABEL[lv.leave_type] ?? lv.leave_type} · {lv.start_date} s/d {lv.end_date} ({lv.days} hari)
                </span>
                {lv.status === 'pending' ? (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <input
                      value={lvDecisionNotes[lv.id] ?? ''}
                      onChange={(e) => setLvDecisionNotes((prev) => ({ ...prev, [lv.id]: e.target.value }))}
                      placeholder="Catatan keputusan (opsional)"
                      maxLength={200}
                      aria-label={`Catatan keputusan cuti ${empName(lv.employee_id)}`}
                      className="min-h-11 w-48 max-w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'leave_decision', id: lv.id, decision: 'APPROVED', note: lvDecisionNotes[lv.id] ?? '' }, `Cuti ${empName(lv.employee_id)} disetujui.`)}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-success-border)] px-3 text-[11px] font-semibold text-[var(--v2-success-fg)]"
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'leave_decision', id: lv.id, decision: 'REJECTED', note: lvDecisionNotes[lv.id] ?? '' }, `Cuti ${empName(lv.employee_id)} ditolak.`)}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                    >
                      Tolak
                    </button>
                  </div>
                ) : (
                  <span className={'shrink-0 font-mono text-[10px] ' + (lv.status === 'approved' ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]')}>
                    {lv.status}{lv.decision_note ? ` · ${lv.decision_note}` : ''}
                  </span>
                )}
              </div>
            ))}
            {(data?.leaveRequests?.length ?? 0) === 0 && <p className="text-[11px] text-[var(--v2-text-faint)]">Belum ada pengajuan cuti.</p>}
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
