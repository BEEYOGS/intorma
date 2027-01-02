import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Lock, RefreshCw, UsersRound } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
import { digitsOnly, formatIdInput, rupiah, tanggalJam } from '../../lib/format';
import { Select } from '../../components/ui/Input';
import { DatePicker, DateTimePicker } from '../../components/ui/DatePicker';
import { TimePicker } from '../../components/ui/TimePicker';
import { MonthPicker } from '../../components/ui/MonthPicker';

interface HrSnapshot {
  employees: Array<{
    id: string;
    employee_code: string;
    full_name: string;
    employment_type: string;
    job_grade: string;
    regency_code: string;
    basic_salary: number;
    fixed_allowances: number;
    non_fixed_allowances: number;
    linked_username?: string | null;
  }>;
  attendanceEvents: Array<{
    id: string;
    employee_id: string;
    event_type: string;
    event_at: string;
    source: string;
    note: string;
  }>;
  attendanceAdjustments: Array<{
    id: string;
    employee_id: string;
    event_type: string;
    adjusted_event_at: string;
    reason: string;
    status: string;
  }>;
  leaveRequests: Array<{
    id: string;
    employee_id: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    days: number;
    status: string;
    decision_note?: string;
  }>;
  leaveBalances?: Array<{
    employeeId: string;
    year: number;
    entitlementDays: number;
    carryoverDays: number;
    usedDays: number;
    remainingDays: number;
  }>;
  workSchedules?: Array<{
    employee_id: string;
    shift_start_time: string;
    shift_end_time: string;
    break_duration_minutes: number;
    late_tolerance_minutes: number;
  }>;
  overtimeRequests: Array<{
    id: string;
    employee_id: string;
    work_date: string;
    hours: number;
    status: string;
    reason: string;
    worker_consented: boolean;
  }>;
  payrollAdjustments?: Array<{
    id: string;
    employee_id: string;
    period_key: string;
    kind: string;
    amount: number;
    note: string;
    updated_by?: string;
    updated_at?: string;
  }>;
  salaryRevisions?: Array<{
    id: string;
    employee_id: string;
    effective_date: string;
    basic_salary: number;
    fixed_allowances: number;
    non_fixed_allowances: number;
    reason: string;
    created_by?: string;
    updated_by?: string;
    updated_at?: string;
  }>;
  payrollPeriods: Array<{
    period_key: string;
    status: string;
    total_gross?: number;
    total_deductions?: number;
    total_take_home: number;
    total_employer_cost?: number;
    snapshot_json: {
      anomalies?: string[];
      rows?: Array<{
        employeeId: string;
        employeeCode: string;
        fullName: string;
        attendanceSummary?: {
          presentDays: number;
          lateDays: number;
          lateMinutes: number;
          earlyLeaveDays: number;
          earlyLeaveMinutes: number;
          missingClockOutDays: number;
          breakMinutes: number;
          netWorkMinutes: number;
        };
        payroll: {
          grossPay: number;
          employeeDeductions: number;
          takeHomePay: number;
          employerTotalCost: number;
        };
      }>;
    };
    updated_at: string;
  }>;
}

type HrTab = 'karyawan' | 'absensi' | 'lembur' | 'cuti' | 'payroll';

const EMP_TYPE_LABEL: Record<string, string> = {
  PKWTT: 'Tetap (PKWTT)',
  PKWT: 'Kontrak (PKWT)',
  DAILY: 'Harian lepas',
  APPRENTICESHIP: 'Magang',
};

const LEAVE_TYPE_LABEL: Record<string, string> = {
  annual: 'Cuti tahunan',
  sick: 'Sakit',
  permit: 'Izin',
  unpaid: 'Cuti di luar tanggungan',
};

const ATT_EVENT_LABEL: Record<string, string> = {
  clock_in: 'Masuk kerja',
  break_start: 'Mulai istirahat',
  break_end: 'Selesai istirahat',
  clock_out: 'Pulang kerja',
};

const PAYROLL_ADJUSTMENT_LABEL: Record<string, string> = {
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

export function AdminHrPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<HrSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<HrTab>('karyawan');
  const [periodKey, setPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [reopenReason, setReopenReason] = useState('');
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});

  // Employee form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [empType, setEmpType] = useState<'PKWTT' | 'PKWT' | 'DAILY' | 'APPRENTICESHIP'>('PKWTT');
  const [regency, setRegency] = useState('6172');
  const [salary, setSalary] = useState('3563682');

  // Attendance & adjustment form
  const [attEmpId, setAttEmpId] = useState('');
  const [attType, setAttType] = useState<'clock_in' | 'clock_out' | 'break_start' | 'break_end'>('clock_in');
  const [attNote, setAttNote] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjTime, setAdjTime] = useState(() => `${new Date().toISOString().slice(0, 10)}T08:00`);

  // Owner-editable work schedule (synced with Config Registry)
  const [schedStart, setSchedStart] = useState('08:00');
  const [schedEnd, setSchedEnd] = useState('17:00');
  const [schedBreak, setSchedBreak] = useState('90');
  const [schedTol, setSchedTol] = useState('10');
  const [savingSched, setSavingSched] = useState(false);

  // Per-employee work schedule override (falls back to global schedule above)
  const [wsEmpId, setWsEmpId] = useState('');
  const [wsStart, setWsStart] = useState('08:00');
  const [wsEnd, setWsEnd] = useState('17:00');
  const [wsBreak, setWsBreak] = useState('90');
  const [wsTol, setWsTol] = useState('10');

  // Overtime form
  const [otEmpId, setOtEmpId] = useState('');
  const [otDate, setOtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [otHours, setOtHours] = useState('2');
  const [otReason, setOtReason] = useState('');
  const [otConsented, setOtConsented] = useState(true);

  // Leave form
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

  // Salary revision form (effective-dated basic salary & allowances)
  const [srEmpId, setSrEmpId] = useState('');
  const [srEffectiveDate, setSrEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [srBasic, setSrBasic] = useState('');
  const [srFixed, setSrFixed] = useState('');
  const [srNonFixed, setSrNonFixed] = useState('');
  const [srReason, setSrReason] = useState('');

  // Payroll adjustment form (manual earning/deduction/employer cost per employee & period)
  const [paEmpId, setPaEmpId] = useState('');
  const [paKind, setPaKind] = useState('bonus');
  const [paAmount, setPaAmount] = useState('');
  const [paNote, setPaNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/ops/hr', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as HrSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat HR (${res.status}).`);
      setData(json);
      const firstId = json.employees[0]?.id ?? '';
      if (firstId) {
        setAttEmpId((v) => v || firstId);
        setWsEmpId((v) => v || firstId);
        setOtEmpId((v) => v || firstId);
        setLvEmpId((v) => v || firstId);
        setLvBalanceEmpId((v) => v || firstId);
        setPaEmpId((v) => v || firstId);
        setSrEmpId((v) => v || firstId);
        const firstEmp = json.employees[0];
        setSrBasic((v) => v || String(firstEmp.basic_salary));
        setSrFixed((v) => v || String(firstEmp.fixed_allowances ?? 0));
        setSrNonFixed((v) => v || String(firstEmp.non_fixed_allowances ?? 0));
      }
      const cfgRes = await adminFetch('/api/admin/config', undefined, () => navigate('/admin/login'));
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json().catch(() => null)) as { effective?: Record<string, { value?: unknown }> } | null;
        if (cfg?.effective) {
          if (typeof cfg.effective['hr.shift_start_time']?.value === 'string') setSchedStart(cfg.effective['hr.shift_start_time'].value as string);
          if (typeof cfg.effective['hr.shift_end_time']?.value === 'string') setSchedEnd(cfg.effective['hr.shift_end_time'].value as string);
          if (cfg.effective['hr.break_duration_minutes']?.value != null) setSchedBreak(String(cfg.effective['hr.break_duration_minutes'].value));
          if (cfg.effective['hr.late_tolerance_minutes']?.value != null) setSchedTol(String(cfg.effective['hr.late_tolerance_minutes'].value));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat HR.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (url: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body: unknown, okMsg: string, onOk?: () => void) => {
    setError('');
    setNotice('');
    const res = await adminFetch(url, {
      method,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    }, () => navigate('/admin/login'));
    if (res.status === 401) return;
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || `Operasi gagal (${res.status}).`);
      return;
    }
    setNotice(okMsg);
    onOk?.();
    await load();
  };

  const saveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSched(true);
    setError('');
    setNotice('');
    try {
      const updates: Array<{ key: string; value: unknown }> = [
        { key: 'hr.shift_start_time', value: schedStart.trim() },
        { key: 'hr.shift_end_time', value: schedEnd.trim() },
        { key: 'hr.break_duration_minutes', value: Number.parseInt(schedBreak, 10) },
        { key: 'hr.late_tolerance_minutes', value: Number.parseInt(schedTol, 10) },
      ];
      for (const u of updates) {
        const dRes = await adminFetch(
          '/api/admin/config/draft',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: u.key, value: u.value, reason: 'Pembaruan jadwal kerja dari HR & Payroll' }),
          },
          () => navigate('/admin/login'),
        );
        if (dRes.status === 401) return;
        const dJson = (await dRes.json().catch(() => ({}))) as { error?: string; draft?: { id: string } };
        if (!dRes.ok || !dJson.draft?.id) {
          setError(dJson.error || `Gagal menyimpan ${u.key}.`);
          return;
        }
        const pRes = await adminFetch(
          `/api/admin/config/${encodeURIComponent(dJson.draft.id)}/publish`,
          { method: 'POST' },
          () => navigate('/admin/login'),
        );
        if (pRes.status === 401) return;
        if (!pRes.ok) {
          const pJson = (await pRes.json().catch(() => ({}))) as { error?: string };
          setError(pJson.error || `Gagal mengaktifkan ${u.key}.`);
          return;
        }
      }
      setNotice(`Jadwal kerja diperbarui: ${schedStart}–${schedEnd} WIB · Istirahat ${schedBreak} mnt · Toleransi ${schedTol} mnt.`);
      await load();
    } finally {
      setSavingSched(false);
    }
  };

  const empName = (id: string) => {
    const found = data?.employees.find((e) => e.id === id);
    return found ? `${found.employee_code} · ${found.full_name}` : id;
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
      setWsStart(schedStart);
      setWsEnd(schedEnd);
      setWsBreak(schedBreak);
      setWsTol(schedTol);
    }
  };

  const tabs: Array<{ id: HrTab; label: string }> = [
    { id: 'karyawan', label: `Karyawan (${data?.employees.length ?? 0})` },
    { id: 'absensi', label: `Absensi (${data?.attendanceEvents?.length ?? 0})` },
    { id: 'lembur', label: `Lembur (${data?.overtimeRequests?.length ?? 0})` },
    { id: 'cuti', label: `Cuti (${data?.leaveRequests?.length ?? 0})` },
    { id: 'payroll', label: `Payroll (${data?.payrollPeriods?.length ?? 0})` },
  ];

  return (
    <AdminShell active="hr" title="HR & Payroll">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <UsersRound className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              HR, Absensi &amp; Payroll
            </h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Kelola data karyawan, riwayat kehadiran permanen, lembur terverifikasi, cuti, dan penggajian bulanan.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Modul HR & Payroll">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                tab === t.id
                  ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                  : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] p-3 text-xs text-[var(--v2-success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">{error}</p>}

        {tab === 'karyawan' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/hr/employees',
                  'POST',
                  {
                    employee_code: code,
                    full_name: name,
                    employment_type: empType,
                    regency_code: regency,
                    job_grade: 'G1',
                    employment_start_date: new Date().toISOString().slice(0, 10),
                    basic_salary: Number.parseInt(digitsOnly(salary), 10) || 0,
                  },
                  `Karyawan ${name} ditambahkan.`,
                  () => {
                    setCode('');
                    setName('');
                  },
                );
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (EMP-01)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama lengkap" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Jenis hubungan" value={empType} onChange={(e) => setEmpType(e.target.value as typeof empType)}>
                <option value="PKWTT">Tetap (PKWTT)</option>
                <option value="PKWT">Kontrak (PKWT)</option>
                <option value="DAILY">Harian lepas</option>
                <option value="APPRENTICESHIP">Magang</option>
              </Select>
              <Select aria-label="Wilayah UMK" value={regency} onChange={(e) => setRegency(e.target.value)}>
                <option value="6172">Singkawang</option>
                <option value="6102">Mempawah</option>
                <option value="6171">Pontianak</option>
                <option value="6104">Ketapang</option>
                <option value="6101">Sambas</option>
                <option value="6112">Kubu Raya</option>
              </Select>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[11px] text-[var(--v2-text-faint)]">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Gaji pokok"
                  value={formatIdInput(salary)}
                  onChange={(e) => setSalary(digitsOnly(e.target.value))}
                  placeholder="Gaji pokok"
                  className="min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] pl-9 pr-3 font-mono text-xs tabular-nums"
                />
              </div>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2 lg:col-span-5">
                Tambah Karyawan
              </button>
            </form>
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              {(data?.employees ?? []).map((emp) => (
                <div key={emp.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 first:border-t-0 first:pt-0">
                  <span><strong>{emp.employee_code}</strong> · {emp.full_name} ({EMP_TYPE_LABEL[emp.employment_type] ?? emp.employment_type}/{emp.job_grade} · {emp.regency_code})</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={linkDrafts[emp.id] ?? emp.linked_username ?? ''}
                      onChange={(e) => setLinkDrafts((prev) => ({ ...prev, [emp.id]: e.target.value }))}
                      placeholder="username login (absen mandiri)"
                      aria-label={`Username login untuk ${emp.full_name}`}
                      className="min-h-9 w-44 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void send(
                          `/api/admin/ops/hr/employees/${encodeURIComponent(emp.id)}/link-user`,
                          'PATCH',
                          { username: linkDrafts[emp.id] ?? emp.linked_username ?? '' },
                          `Tautan akun untuk ${emp.full_name} diperbarui.`,
                        )
                      }
                      className="min-h-9 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-2.5 text-[11px] font-medium"
                    >
                      Tautkan
                    </button>
                    <span className="font-mono">{rupiah(emp.basic_salary + emp.fixed_allowances)}</span>
                  </div>
                </div>
              ))}
              {(data?.employees.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada data karyawan.</p>}
            </div>

            <div className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
              <div>
                <p className="text-sm font-semibold">Revisi Gaji Karyawan</p>
                <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">
                  Revisi berlaku pada preview payroll periode yang tanggal acuannya (tanggal 28) sudah melewati tanggal efektif.
                  Data master karyawan tidak diubah otomatis.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(
                    '/api/admin/ops/hr/salary-revisions',
                    'PUT',
                    {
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
                }}
                className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
              >
                <label className="grid gap-1 text-[11px] text-[var(--v2-text-faint)]">
                  <span>Karyawan</span>
                  <Select
                    aria-label="Karyawan revisi gaji"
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
                </label>
                <label className="grid gap-1 text-[11px] text-[var(--v2-text-faint)]">
                  <span>Tanggal efektif</span>
                  <DatePicker
                    aria-label="Tanggal efektif revisi gaji"
                    value={srEffectiveDate}
                    clearable={false}
                    onChange={setSrEffectiveDate}
                  />
                </label>
                <label className="grid gap-1 text-[11px] text-[var(--v2-text-faint)]">
                  <span>Gaji pokok</span>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[11px] text-[var(--v2-text-faint)]">Rp</span>
                    <input
                      required
                      aria-label="Gaji pokok revisi"
                      type="text"
                      inputMode="numeric"
                      value={formatIdInput(srBasic)}
                      onChange={(e) => setSrBasic(digitsOnly(e.target.value))}
                      placeholder="Gaji pokok (Rp)"
                      className="min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] pl-9 pr-3 font-mono text-xs tabular-nums text-[var(--v2-text-base)]"
                    />
                  </div>
                </label>
                <label className="grid gap-1 text-[11px] text-[var(--v2-text-faint)]">
                  <span>Tunjangan tetap</span>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[11px] text-[var(--v2-text-faint)]">Rp</span>
                    <input
                      aria-label="Tunjangan tetap revisi"
                      type="text"
                      inputMode="numeric"
                      value={formatIdInput(srFixed)}
                      onChange={(e) => setSrFixed(digitsOnly(e.target.value))}
                      placeholder="Tunjangan tetap (Rp)"
                      className="min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] pl-9 pr-3 font-mono text-xs tabular-nums text-[var(--v2-text-base)]"
                    />
                  </div>
                </label>
                <label className="grid gap-1 text-[11px] text-[var(--v2-text-faint)]">
                  <span>Tunjangan tidak tetap</span>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[11px] text-[var(--v2-text-faint)]">Rp</span>
                    <input
                      aria-label="Tunjangan tidak tetap revisi"
                      type="text"
                      inputMode="numeric"
                      value={formatIdInput(srNonFixed)}
                      onChange={(e) => setSrNonFixed(digitsOnly(e.target.value))}
                      placeholder="Tunjangan tidak tetap (Rp)"
                      className="min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] pl-9 pr-3 font-mono text-xs tabular-nums text-[var(--v2-text-base)]"
                    />
                  </div>
                </label>
                <input
                  aria-label="Alasan revisi gaji"
                  maxLength={200}
                  value={srReason}
                  onChange={(e) => setSrReason(e.target.value)}
                  placeholder="Alasan revisi (opsional)"
                  className="min-h-11 self-end rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs lg:col-span-2"
                />
                <button
                  type="submit"
                  disabled={!srEmpId || !srBasic}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 self-end"
                >
                  Simpan Revisi Gaji
                </button>
              </form>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold">Daftar Revisi Gaji</p>
                  <span className="text-[11px] text-[var(--v2-text-muted)]">{salaryRevisions.length} baris</span>
                </div>
                {salaryRevisions.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{empName(r.employee_id)} · Efektif {r.effective_date}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
                        Gaji pokok {rupiah(r.basic_salary)} · Tunjangan tetap {rupiah(r.fixed_allowances)} · Tunjangan tidak tetap {rupiah(r.non_fixed_allowances)}
                        {r.reason ? ` · ${r.reason}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Hapus revisi gaji ${r.effective_date} ${empName(r.employee_id)}`}
                      onClick={() =>
                        void send(
                          `/api/admin/ops/hr/salary-revisions/${encodeURIComponent(r.id)}`,
                          'DELETE',
                          undefined,
                          `Revisi gaji efektif ${r.effective_date} dihapus.`,
                        )
                      }
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
                {salaryRevisions.length === 0 && (
                  <p className="text-[11px] text-[var(--v2-text-muted)]">Belum ada revisi gaji. Preview payroll memakai gaji master karyawan.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'absensi' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <form
              onSubmit={saveSchedule}
              className="grid gap-2.5 rounded-lg border border-[var(--v2-border-focus)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-5"
            >
              <p className="text-sm font-semibold sm:col-span-2 lg:col-span-5">
                Pengaturan Jam Masuk, Istirahat &amp; Pulang (Khusus Owner)
              </p>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Jam masuk (WIB)
                <TimePicker aria-label="Jam masuk (WIB)" value={schedStart} onChange={setSchedStart} />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Jam pulang (WIB)
                <TimePicker aria-label="Jam pulang (WIB)" value={schedEnd} onChange={setSchedEnd} />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Istirahat (menit)
                <input required type="number" min={0} max={240} value={schedBreak} onChange={(e) => setSchedBreak(e.target.value)} className="min-h-10 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Toleransi telat (mnt)
                <input required type="number" min={0} max={60} value={schedTol} onChange={(e) => setSchedTol(e.target.value)} className="min-h-10 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <button disabled={savingSched} type="submit" className="min-h-10 self-end cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-60">
                {savingSched ? 'Menyimpan…' : 'Simpan & Aktifkan'}
              </button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  `/api/admin/ops/hr/employees/${encodeURIComponent(wsEmpId)}/schedule`,
                  'PUT',
                  {
                    shiftStartTime: wsStart,
                    shiftEndTime: wsEnd,
                    breakDurationMinutes: Math.max(0, Number.parseInt(wsBreak, 10) || 0),
                    lateToleranceMinutes: Math.max(0, Number.parseInt(wsTol, 10) || 0),
                  },
                  `Jadwal khusus ${empName(wsEmpId)} disimpan.`,
                );
              }}
              className="grid gap-2.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-6">
                <p className="text-sm font-semibold">Jadwal Kerja Khusus per Karyawan</p>
                <span className="text-[11px] text-[var(--v2-text-muted)]">
                  {wsEmpId && wsOverrideFor(wsEmpId)
                    ? `Jadwal khusus aktif: ${wsOverrideFor(wsEmpId)!.shift_start_time}–${wsOverrideFor(wsEmpId)!.shift_end_time} WIB`
                    : 'Belum ada jadwal khusus — memakai jadwal global'}
                </span>
              </div>
              <Select
                aria-label="Karyawan jadwal khusus"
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
                <input required aria-label="Istirahat jadwal khusus" type="number" min={0} max={240} value={wsBreak} onChange={(e) => setWsBreak(e.target.value)} className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-[var(--v2-text-muted)]">
                Toleransi telat (mnt)
                <input required aria-label="Toleransi telat jadwal khusus" type="number" min={0} max={60} value={wsTol} onChange={(e) => setWsTol(e.target.value)} className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs text-[var(--v2-text-base)]" />
              </label>
              <div className="flex flex-wrap items-end gap-2">
                <button disabled={!wsEmpId} type="submit" className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">
                  Simpan Jadwal Khusus
                </button>
                <button
                  type="button"
                  disabled={!wsEmpId}
                  onClick={() =>
                    void send(
                      `/api/admin/ops/hr/employees/${encodeURIComponent(wsEmpId)}/schedule`,
                      'DELETE',
                      undefined,
                      `Jadwal khusus ${empName(wsEmpId)} dihapus — kembali ke jadwal global.`,
                      () => fillWsFromEmployee(wsEmpId),
                    )
                  }
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50"
                >
                  Pakai Jadwal Global
                </button>
              </div>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/hr/attendance',
                  'POST',
                  { employeeId: attEmpId, eventType: attType, source: 'admin-ui', note: attNote },
                  `Event ${ATT_EVENT_LABEL[attType] ?? attType} tercatat.`,
                  () => setAttNote(''),
                );
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Clock className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" /> Catat Event Absensi</h3>
              <Select aria-label="Karyawan absensi" value={attEmpId} onChange={(e) => setAttEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>)}
              </Select>
              <Select aria-label="Jenis event" value={attType} onChange={(e) => setAttType(e.target.value as typeof attType)}>
                <option value="clock_in">Masuk kerja</option>
                <option value="break_start">Mulai istirahat</option>
                <option value="break_end">Selesai istirahat</option>
                <option value="clock_out">Pulang kerja</option>
              </Select>
              <input value={attNote} onChange={(e) => setAttNote(e.target.value)} placeholder="Catatan (opsional)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button disabled={!attEmpId} type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">
                Catat Kehadiran
              </button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/hr/attendance/adjustments',
                  'POST',
                  { employeeId: attEmpId, eventType: attType, adjustedEventAt: new Date(adjTime).toISOString(), reason: adjReason },
                  'Pengajuan koreksi absensi tersimpan (data asli tidak diubah).',
                  () => setAdjReason(''),
                );
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4"
            >
              <h3 className="text-sm font-semibold">Ajukan Koreksi Kehadiran</h3>
              <DateTimePicker aria-label="Waktu koreksi absensi" value={adjTime} onChange={setAdjTime} />
              <input required minLength={5} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Alasan koreksi (min 5 karakter)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button disabled={!attEmpId} type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50">
                Ajukan Koreksi
              </button>
            </form>
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs lg:col-span-2">
              <h3 className="font-semibold">Riwayat Event &amp; Koreksi</h3>
              {(data?.attendanceEvents ?? []).slice(0, 15).map((ev) => (
                <div key={ev.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 font-mono">
                  <span>{empName(ev.employee_id)} · {ATT_EVENT_LABEL[ev.event_type] ?? ev.event_type}</span>
                  <span className="text-[var(--v2-text-muted)]">{tanggalJam(ev.event_at)}</span>
                </div>
              ))}
              {(data?.attendanceAdjustments ?? []).slice(0, 10).map((adj) => (
                <div key={adj.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2">
                  <span className="min-w-0 text-[var(--v2-text-muted)]">
                    Koreksi <strong className="text-[var(--v2-text-base)]">{empName(adj.employee_id)}</strong> · {ATT_EVENT_LABEL[adj.event_type] ?? adj.event_type} @{' '}
                    <span className="font-mono">{tanggalJam(adj.adjusted_event_at)}</span> — {adj.reason}
                  </span>
                  {adj.status === 'pending' ? (
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void send(
                            `/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adj.id)}`,
                            'PATCH',
                            { decision: 'APPROVED' },
                            'Koreksi absensi disetujui dan dicatat sebagai event baru.',
                          )
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-success-border)] px-3 text-[11px] font-semibold text-[var(--v2-success-fg)]"
                      >
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void send(
                            `/api/admin/ops/hr/attendance/adjustments/${encodeURIComponent(adj.id)}`,
                            'PATCH',
                            { decision: 'REJECTED' },
                            'Koreksi absensi ditolak.',
                          )
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                      >
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <span
                      className={
                        'shrink-0 font-mono text-[10px] ' +
                        (adj.status === 'approved' ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]')
                      }
                    >
                      {adj.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'lembur' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/hr/overtime',
                  'POST',
                  { employeeId: otEmpId, workDate: otDate, hours: Number(otHours) || 1, reason: otReason, workerConsented: otConsented },
                  'Pengajuan lembur dibuat.',
                  () => setOtReason(''),
                );
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Select aria-label="Karyawan lembur" value={otEmpId} onChange={(e) => setOtEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>)}
              </Select>
              <DatePicker aria-label="Tanggal lembur" value={otDate} clearable={false} onChange={setOtDate} />
              <input type="number" step="0.5" min="0.5" max="16" value={otHours} onChange={(e) => setOtHours(e.target.value)} placeholder="Jam" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <label className="flex min-h-11 items-center gap-2 text-xs">
                <input type="checkbox" checked={otConsented} onChange={(e) => setOtConsented(e.target.checked)} />
                Persetujuan tertulis pekerja
              </label>
              <input required minLength={3} value={otReason} onChange={(e) => setOtReason(e.target.value)} placeholder="Alasan / SPK lembur" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs sm:col-span-2 lg:col-span-3" />
              <button disabled={!otEmpId} type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">
                Ajukan Lembur
              </button>
            </form>
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              {(data?.overtimeRequests ?? []).map((ot) => (
                <div key={ot.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 first:border-t-0 first:pt-0">
                  <span><strong>{empName(ot.employee_id)}</strong> · {ot.work_date} · {ot.hours} jam · {ot.reason} <span className="font-mono text-[var(--v2-text-muted)]">({ot.status})</span></span>
                  {ot.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void send(`/api/admin/ops/hr/overtime/${encodeURIComponent(ot.id)}`, 'PATCH', { decision: 'APPROVED_AND_VERIFIED' }, 'Lembur disetujui & diverifikasi.')} className="min-h-9 cursor-pointer rounded border border-[var(--v2-success-border)] px-2.5 text-[11px] text-[var(--v2-success-fg)]">Setujui</button>
                      <button type="button" onClick={() => void send(`/api/admin/ops/hr/overtime/${encodeURIComponent(ot.id)}`, 'PATCH', { decision: 'REJECTED' }, 'Lembur ditolak.')} className="min-h-9 cursor-pointer rounded border border-[var(--v2-danger-border)] px-2.5 text-[11px] text-[var(--v2-danger-fg)]">Tolak</button>
                    </div>
                  )}
                </div>
              ))}
              {(data?.overtimeRequests?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada pengajuan lembur.</p>}
            </div>
          </div>
        )}

        {tab === 'cuti' && (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              <h3 className="text-sm font-semibold">Saldo Cuti Tahunan {new Date().getFullYear()}</h3>
              <div className="flex flex-wrap gap-2">
                {(data?.leaveBalances ?? []).map((b) => (
                  <div key={b.employeeId} className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-1.5">
                    <strong>{empName(b.employeeId)}</strong> · sisa{' '}
                    <span className="font-mono font-semibold">{b.remainingDays}</span> hari
                    <span className="text-[var(--v2-text-muted)]"> (jatah {b.entitlementDays} + carryover {b.carryoverDays}, terpakai {b.usedDays})</span>
                  </div>
                ))}
                {(data?.leaveBalances?.length ?? 0) === 0 && (
                  <p className="text-[var(--v2-text-muted)]">Belum ada data saldo cuti karyawan.</p>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(
                    '/api/admin/ops/hr/leave/balances',
                    'PUT',
                    {
                      employeeId: lvBalanceEmpId,
                      year: Number.parseInt(lvBalanceYear, 10) || new Date().getFullYear(),
                      entitlementDays: Math.max(0, Number.parseInt(lvEntitlement, 10) || 0),
                      carryoverDays: Math.max(0, Number.parseInt(lvCarryover, 10) || 0),
                      note: lvBalanceNote,
                    },
                    'Saldo cuti tahunan diperbarui.',
                    () => setLvBalanceNote(''),
                  );
                }}
                className="grid gap-2 border-t border-[var(--v2-border-base)] pt-3 sm:grid-cols-2 lg:grid-cols-6"
              >
                <Select aria-label="Karyawan saldo cuti" value={lvBalanceEmpId} onChange={(e) => setLvBalanceEmpId(e.target.value)}>
                  {(data?.employees ?? []).map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>)}
                </Select>
                <input type="number" min={2000} max={2100} aria-label="Tahun saldo cuti" value={lvBalanceYear} onChange={(e) => setLvBalanceYear(e.target.value)} placeholder="Tahun" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs" />
                <input type="number" min={0} max={365} aria-label="Jatah cuti tahunan" value={lvEntitlement} onChange={(e) => setLvEntitlement(e.target.value)} placeholder="Jatah hari" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs" />
                <input type="number" min={0} max={365} aria-label="Carryover cuti" value={lvCarryover} onChange={(e) => setLvCarryover(e.target.value)} placeholder="Carryover" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 font-mono text-xs" />
                <input value={lvBalanceNote} onChange={(e) => setLvBalanceNote(e.target.value)} placeholder="Catatan saldo (opsional)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
                <button disabled={!lvBalanceEmpId} type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50">
                  Simpan Saldo
                </button>
              </form>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/hr/leave',
                  'POST',
                  { employeeId: lvEmpId, leaveType: lvType, startDate: lvStart, endDate: lvEnd, days: Math.max(1, Number.parseInt(lvDays, 10) || 1), reason: lvReason },
                  'Pengajuan cuti tercatat.',
                  () => setLvReason(''),
                );
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <Select aria-label="Karyawan cuti" value={lvEmpId} onChange={(e) => setLvEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>)}
              </Select>
              <Select aria-label="Tipe cuti" value={lvType} onChange={(e) => setLvType(e.target.value as typeof lvType)}>
                <option value="annual">Cuti tahunan</option>
                <option value="sick">Sakit</option>
                <option value="permit">Izin</option>
                <option value="unpaid">Cuti di luar tanggungan</option>
              </Select>
              <DatePicker aria-label="Tanggal mulai cuti" value={lvStart} clearable={false} onChange={setLvStart} />
              <DatePicker aria-label="Tanggal selesai cuti" value={lvEnd} clearable={false} onChange={setLvEnd} />
              <input type="number" min={1} max={90} value={lvDays} onChange={(e) => setLvDays(e.target.value)} placeholder="Hari" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input value={lvReason} onChange={(e) => setLvReason(e.target.value)} placeholder="Alasan cuti" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs sm:col-span-2 lg:col-span-4" />
              <button disabled={!lvEmpId} type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">
                Ajukan Cuti
              </button>
            </form>
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              {(data?.leaveRequests ?? []).map((lv) => (
                <div key={lv.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 first:border-t-0 first:pt-0">
                  <span className="min-w-0 text-[var(--v2-text-muted)]">
                    <strong className="text-[var(--v2-text-base)]">{empName(lv.employee_id)}</strong> · {LEAVE_TYPE_LABEL[lv.leave_type] ?? lv.leave_type} · {lv.start_date} s/d {lv.end_date} ({lv.days} hari)
                  </span>
                  {lv.status === 'pending' ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <input
                        value={lvDecisionNotes[lv.id] ?? ''}
                        onChange={(e) => setLvDecisionNotes((prev) => ({ ...prev, [lv.id]: e.target.value }))}
                        placeholder="Catatan keputusan (opsional)"
                        aria-label={`Catatan keputusan cuti ${empName(lv.employee_id)}`}
                        className="min-h-11 w-48 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void send(
                            `/api/admin/ops/hr/leave/${encodeURIComponent(lv.id)}`,
                            'PATCH',
                            { decision: 'APPROVED', note: lvDecisionNotes[lv.id] ?? '' },
                            `Cuti ${empName(lv.employee_id)} disetujui.`,
                          )
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-success-border)] px-3 text-[11px] font-semibold text-[var(--v2-success-fg)]"
                      >
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void send(
                            `/api/admin/ops/hr/leave/${encodeURIComponent(lv.id)}`,
                            'PATCH',
                            { decision: 'REJECTED', note: lvDecisionNotes[lv.id] ?? '' },
                            `Cuti ${empName(lv.employee_id)} ditolak.`,
                          )
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                      >
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <span
                      className={
                        'shrink-0 font-mono text-[10px] ' +
                        (lv.status === 'approved' ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]')
                      }
                    >
                      {lv.status}{lv.decision_note ? ` · ${lv.decision_note}` : ''}
                    </span>
                  )}
                </div>
              ))}
              {(data?.leaveRequests?.length ?? 0) === 0 && <p className="text-[var(--v2-text-muted)]">Belum ada pengajuan cuti.</p>}
            </div>
          </div>
        )}

        {tab === 'payroll' && (
          <div className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <div className="flex flex-wrap gap-2">
              <MonthPicker aria-label="Periode payroll" value={periodKey} onChange={setPeriodKey} />
              <button type="button" onClick={() => void send('/api/admin/ops/payroll/preview', 'POST', { periodKey }, `Preview payroll ${periodKey} diperbarui.`)} className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">
                Hitung Preview
              </button>
              <button type="button" onClick={() => void send(`/api/admin/ops/payroll/periods/${encodeURIComponent(periodKey)}/status`, 'POST', { targetStatus: 'LOCKED' }, `Periode ${periodKey} dikunci.`)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md border border-[var(--v2-border-strong)] px-3 text-xs">
                <Lock className="size-3.5" aria-hidden="true" /> Kunci Periode
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Alasan reopen periode terkunci (opsional audit)" className="min-h-11 flex-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button type="button" onClick={() => void send(`/api/admin/ops/payroll/periods/${encodeURIComponent(periodKey)}/status`, 'POST', { targetStatus: 'REOPENED_WITH_APPROVAL', reason: reopenReason }, `Periode ${periodKey} dibuka ulang dengan persetujuan.`, () => setReopenReason(''))} className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-warning-border)] px-3 text-xs text-[var(--v2-warning-fg)]">
                Reopen Beralasan
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(
                  '/api/admin/ops/payroll/adjustments',
                  'PUT',
                  {
                    employeeId: paEmpId,
                    periodKey,
                    kind: paKind,
                    amount: Number(digitsOnly(paAmount)),
                    note: paNote,
                  },
                  `Penyesuaian ${PAYROLL_ADJUSTMENT_LABEL[paKind] ?? paKind} untuk ${empName(paEmpId)} periode ${periodKey} disimpan.`,
                  () => {
                    setPaAmount('');
                    setPaNote('');
                  },
                );
              }}
              className="grid gap-2.5 border-t border-[var(--v2-border-base)] pt-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="sm:col-span-2 lg:col-span-5">
                <p className="text-sm font-semibold">Penyesuaian Payroll per Karyawan</p>
                <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">
                  Periode {periodKey}: bonus, komisi, pendapatan lain, potongan BPJS/pajak/kasbon, dan beban pemberi kerja.
                  Simpan ulang kombinasi karyawan + jenis yang sama untuk mengubah nominal.
                </p>
              </div>
              <Select aria-label="Karyawan penyesuaian payroll" value={paEmpId} onChange={(e) => setPaEmpId(e.target.value)}>
                {(data?.employees ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.employee_code} — {emp.full_name}</option>
                ))}
              </Select>
              <Select aria-label="Jenis penyesuaian payroll" value={paKind} onChange={(e) => setPaKind(e.target.value)}>
                {Object.entries(PAYROLL_ADJUSTMENT_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 font-mono text-[11px] text-[var(--v2-text-faint)]">Rp</span>
                <input
                  required
                  aria-label="Nominal penyesuaian payroll"
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(paAmount)}
                  onChange={(e) => setPaAmount(digitsOnly(e.target.value))}
                  placeholder="Nominal (Rp)"
                  className="min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] pl-9 pr-3 font-mono text-xs tabular-nums"
                />
              </div>
              <input
                aria-label="Catatan penyesuaian payroll"
                maxLength={200}
                value={paNote}
                onChange={(e) => setPaNote(e.target.value)}
                placeholder="Catatan (opsional)"
                className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs"
              />
              <button
                type="submit"
                disabled={!paEmpId || !paAmount}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50"
              >
                Simpan Penyesuaian
              </button>
            </form>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Daftar Penyesuaian Periode {periodKey}</p>
                <span className="text-[11px] text-[var(--v2-text-muted)]">{periodAdjustments.length} baris</span>
              </div>
              {periodAdjustments.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {empName(a.employee_id)} · {PAYROLL_ADJUSTMENT_LABEL[a.kind] ?? a.kind}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
                      {a.note ? `${a.note} · ` : ''}Diperbarui {a.updated_by || 'admin'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono">{rupiah(a.amount)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void send(
                          `/api/admin/ops/payroll/adjustments/${encodeURIComponent(a.id)}`,
                          'DELETE',
                          undefined,
                          `Penyesuaian ${PAYROLL_ADJUSTMENT_LABEL[a.kind] ?? a.kind} dihapus.`,
                        )
                      }
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--v2-danger-border)] px-3 text-[11px] font-semibold text-[var(--v2-danger-fg)]"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
              {periodAdjustments.length === 0 && (
                <p className="text-[11px] text-[var(--v2-text-muted)]">Belum ada penyesuaian untuk periode {periodKey}.</p>
              )}
            </div>

            {(data?.payrollPeriods ?? []).map((p) => (
              <div key={p.period_key} className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-3 text-xs">
                <div className="flex flex-wrap justify-between gap-2 font-mono">
                  <span>{p.period_key} · {p.status}</span>
                  <span className="text-[var(--v2-text-accent)]">THP {rupiah(p.total_take_home)}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--v2-text-muted)]">
                  Bruto {rupiah(p.total_gross ?? 0)} · Potongan {rupiah(p.total_deductions ?? 0)} · Beban {rupiah(p.total_employer_cost ?? 0)} · Update: {tanggalJam(p.updated_at)}
                </p>
                {(p.snapshot_json?.rows?.length ?? 0) > 0 && (
                  <details className="mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-[11px] font-medium">
                      Rincian {p.snapshot_json.rows!.length} karyawan
                    </summary>
                    <ul className="mt-1 space-y-1 text-[11px]">
                      {p.snapshot_json.rows!.map((r) => (
                        <li key={r.employeeId} className="border-t border-[var(--v2-border-base)] pt-1">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>{r.employeeCode} · {r.fullName}</span>
                            <span className="font-mono">
                              Bruto {rupiah(r.payroll.grossPay)} · Potongan {rupiah(r.payroll.employeeDeductions)} · THP {rupiah(r.payroll.takeHomePay)}
                            </span>
                          </div>
                          {r.attendanceSummary && (
                            <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
                              Kehadiran: hadir {r.attendanceSummary.presentDays} hari · telat {r.attendanceSummary.lateDays} hari ({r.attendanceSummary.lateMinutes} mnt) · pulang awal {r.attendanceSummary.earlyLeaveDays} hari ({r.attendanceSummary.earlyLeaveMinutes} mnt) · kerja bersih {Math.floor(r.attendanceSummary.netWorkMinutes / 60)}j {r.attendanceSummary.netWorkMinutes % 60}m
                              {r.attendanceSummary.missingClockOutDays > 0 ? ` · ${r.attendanceSummary.missingClockOutDays} hari belum absen pulang` : ''}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {(p.snapshot_json?.anomalies?.length ?? 0) > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-[11px] text-[var(--v2-warning-fg)]">
                    {p.snapshot_json.anomalies?.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
