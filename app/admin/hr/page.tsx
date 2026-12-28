'use client';

import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, Users } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { rupiah, tanggalJam } from '../../../src/lib/format';
import type {
  AttendanceEventRecord,
  EmployeeRecord,
  OvertimeRequestRecord,
  PayrollPeriodRecord,
} from '../../../server/lib/ops-store';

interface HrSnapshot {
  employees: EmployeeRecord[];
  attendanceEvents: AttendanceEventRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  payrollPeriods: PayrollPeriodRecord[];
}

export default function AdminHrPage() {
  const [data, setData] = useState<HrSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [periodKey, setPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));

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

  const [otEmpId, setOtEmpId] = useState('');
  const [otHours, setOtHours] = useState('1');
  const [otReason, setOtReason] = useState('');
  const [otConsent, setOtConsent] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/hr', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as HrSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat data HR (${res.status}).`);
      setData(json);
      if (!otEmpId && json.employees[0]) setOtEmpId(json.employees[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat HR.');
    } finally {
      setLoading(false);
    }
  }, [otEmpId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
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
        basic_salary: Number.parseInt(basicSalary, 10) || 0,
        fixed_allowances: Number.parseInt(fixedAllow, 10) || 0,
        non_fixed_allowances: Number.parseInt(nonFixedAllow, 10) || 0,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menambah karyawan.');
      return;
    }
    setNotice(`Karyawan ${fullName} tersimpan.`);
    setEmpCode('');
    setFullName('');
    await load();
  };

  const postHrAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops/hr/actions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Aksi HR gagal.');
      return;
    }
    setNotice(okMsg);
    await load();
  };

  return (
    <NextAdminShell title="HR & Payroll">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Users className="size-5 text-[var(--accent)]" aria-hidden="true" />
              HR, Absensi &amp; Preview Payroll
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Absensi append-only, validasi PKWT/PKWTT/UMK, lembur berpersetujuan pekerja, dan kunci periode payroll.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

        <section className="card space-y-4 p-5">
          <h2 className="text-base font-semibold">Tambah Karyawan</h2>
          <form onSubmit={handleAddEmployee} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder="Kode (mis. EMP-01)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nama lengkap" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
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
            <input type="date" aria-label="Tanggal mulai" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <input type="number" min={0} aria-label="Gaji pokok" value={basicSalary} onChange={(e) => setBasicSalary(e.target.value)} placeholder="Gaji pokok" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <input type="number" min={0} aria-label="Tunjangan tetap" value={fixedAllow} onChange={(e) => setFixedAllow(e.target.value)} placeholder="Tunj. tetap" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <input type="number" min={0} aria-label="Tunjangan tidak tetap" value={nonFixedAllow} onChange={(e) => setNonFixedAllow(e.target.value)} placeholder="Tunj. tidak tetap" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
            <label className="flex min-h-11 items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={probation} onChange={(e) => setProbation(e.target.checked)} />
              Flag masa percobaan (PKWTT)
            </label>
            <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] sm:col-span-2 lg:col-span-2">
              Simpan Karyawan
            </button>
          </form>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="text-base font-semibold">Karyawan &amp; Absensi Cepat ({data?.employees.length ?? 0})</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2.5">Kode</th>
                  <th className="px-3 py-2.5">Nama</th>
                  <th className="px-3 py-2.5">Status / Grade</th>
                  <th className="px-3 py-2.5">Gaji Tetap</th>
                  <th className="px-3 py-2.5">Absensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {(data?.employees ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">Belum ada data karyawan.</td>
                  </tr>
                ) : (
                  (data?.employees ?? []).map((emp) => (
                    <tr key={emp.id}>
                      <td className="px-3 py-2 font-mono">{emp.employee_code}</td>
                      <td className="px-3 py-2 font-medium">{emp.full_name}</td>
                      <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">{emp.employment_type} · {emp.job_grade} · {emp.regency_code}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">{rupiah(emp.basic_salary + emp.fixed_allowances)}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => void postHrAction({ kind: 'attendance', employeeId: emp.id, eventType: 'clock_in' }, `Clock-in ${emp.full_name} tercatat.`)} className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--border-strong)] px-2.5 text-[11px] hover:bg-[var(--surface-hover)]">Clock-in</button>
                          <button type="button" onClick={() => void postHrAction({ kind: 'attendance', employeeId: emp.id, eventType: 'clock_out' }, `Clock-out ${emp.full_name} tercatat.`)} className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-[var(--border)] px-2.5 text-[11px] hover:bg-[var(--surface-hover)]">Clock-out</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Ajukan &amp; Verifikasi Lembur</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Select aria-label="Pilih karyawan lembur" value={otEmpId} onChange={(e) => setOtEmpId(e.target.value)}>
                {(data?.employees ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.employee_code} — {e.full_name}</option>
                ))}
              </Select>
              <input type="number" min={0.5} step="0.5" value={otHours} onChange={(e) => setOtHours(e.target.value)} placeholder="Jam" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <input value={otReason} onChange={(e) => setOtReason(e.target.value)} placeholder="Alasan lembur" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs sm:col-span-2" />
              <label className="flex min-h-11 items-center gap-2 text-xs text-[var(--text-secondary)]">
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
                className="min-h-11 cursor-pointer rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium disabled:opacity-50"
              >
                Buat Pengajuan
              </button>
            </div>
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {(data?.overtimeRequests ?? []).slice(0, 6).map((ot) => (
                <div key={ot.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs">
                  <span>{ot.work_date} · {ot.hours}j · <strong className="font-mono">{ot.status}</strong></span>
                  {ot.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => void postHrAction({ kind: 'overtime_decision', id: ot.id, decision: 'APPROVED_AND_VERIFIED' }, 'Lembur disetujui.')}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-[var(--on-accent)]"
                    >
                      Approve
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Payroll Preview &amp; Kunci Periode</h2>
            <div className="flex flex-wrap gap-2">
              <input type="month" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <button
                type="button"
                onClick={() => void postHrAction({ kind: 'payroll_preview', periodKey }, `Preview payroll ${periodKey} diperbarui.`)}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
              >
                Hitung Preview
              </button>
              <button
                type="button"
                onClick={() => void postHrAction({ kind: 'payroll_status', periodKey, targetStatus: 'LOCKED' }, `Periode ${periodKey} dikunci.`)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium"
              >
                <Lock className="size-3.5" aria-hidden="true" />
                Kunci
              </button>
            </div>
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {(data?.payrollPeriods ?? []).map((p) => (
                <div key={p.period_key} className="space-y-1 rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{p.period_key} · {p.status}</span>
                    <span className="font-mono tabular-nums text-[var(--accent)]">THP {rupiah(p.total_take_home)}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Bruto {rupiah(p.total_gross ?? 0)} · Potongan {rupiah(p.total_deductions ?? 0)} · Beban {rupiah(p.total_employer_cost ?? 0)} · Update: {tanggalJam(p.updated_at)}
                  </p>
                  {(p.snapshot_json?.rows?.length ?? 0) > 0 && (
                    <details className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[11px] font-medium">
                        Rincian {p.snapshot_json.rows!.length} karyawan
                      </summary>
                      <ul className="mt-1 space-y-1 text-[11px]">
                        {p.snapshot_json.rows!.map((r) => (
                          <li key={r.employeeId} className="border-t border-[var(--border)] pt-1">
                            <div className="flex flex-wrap justify-between gap-2">
                              <span>{r.employeeCode} · {r.fullName}</span>
                              <span className="font-mono">
                                Bruto {rupiah(r.payroll.grossPay)} · Potongan {rupiah(r.payroll.employeeDeductions)} · THP {rupiah(r.payroll.takeHomePay)}
                              </span>
                            </div>
                            {r.attendanceSummary && (
                              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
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
                    <ul className="list-disc pl-4 text-[11px] text-[var(--warning-fg)]">
                      {(p.snapshot_json.anomalies ?? []).map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
