import React, { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, UsersRound } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { getAdminToken } from '../../lib/api';
import { rupiah, tanggalJam } from '../../lib/format';
import { Select } from '../../components/ui/Input';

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
  }>;
  overtimeRequests: Array<{ id: string; work_date: string; hours: number; status: string }>;
  payrollPeriods: Array<{
    period_key: string;
    status: string;
    total_take_home: number;
    snapshot_json: { anomalies?: string[] };
    updated_at: string;
  }>;
}

export function AdminHrPage() {
  const [data, setData] = useState<HrSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [periodKey, setPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [empType, setEmpType] = useState<'PKWTT' | 'PKWT' | 'DAILY' | 'APPRENTICESHIP'>('PKWTT');
  const [regency, setRegency] = useState('6172');
  const [salary, setSalary] = useState('3563682');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops/hr', { headers: { authorization: `Bearer ${getAdminToken()}` } });
      const json = (await res.json().catch(() => ({}))) as HrSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat HR (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat HR.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops/hr/employees', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getAdminToken()}` },
      body: JSON.stringify({
        employee_code: code,
        full_name: name,
        employment_type: empType,
        regency_code: regency,
        job_grade: 'G1',
        employment_start_date: new Date().toISOString().slice(0, 10),
        basic_salary: Number.parseInt(salary, 10) || 0,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menambah karyawan.');
      return;
    }
    setNotice(`Karyawan ${name} ditambahkan.`);
    setCode('');
    setName('');
    await load();
  };

  const runPreview = async () => {
    setError('');
    const res = await fetch('/api/admin/ops/payroll/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getAdminToken()}` },
      body: JSON.stringify({ periodKey }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) setError(json.error || 'Gagal hitung payroll.');
    else {
      setNotice(`Preview payroll ${periodKey} diperbarui.`);
      await load();
    }
  };

  const lockPeriod = async () => {
    setError('');
    const res = await fetch(`/api/admin/ops/payroll/periods/${encodeURIComponent(periodKey)}/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getAdminToken()}` },
      body: JSON.stringify({ targetStatus: 'LOCKED' }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) setError(json.error || 'Gagal mengunci periode.');
    else {
      setNotice(`Periode ${periodKey} dikunci.`);
      await load();
    }
  };

  return (
    <AdminShell active="hr" title="HR & Payroll">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <UsersRound className="size-5 text-[var(--accent)]" aria-hidden="true" />
              HR, Absensi Append-Only &amp; Payroll
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Validasi UMK, PKWT/PKWTT, lembur, dan kunci periode.</p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}
        <form onSubmit={addEmployee} className="grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (EMP-01)" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama lengkap" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
          <Select aria-label="Jenis hubungan" value={empType} onChange={(e) => setEmpType(e.target.value as typeof empType)}>
            <option value="PKWTT">PKWTT</option>
            <option value="PKWT">PKWT</option>
            <option value="DAILY">DAILY</option>
            <option value="APPRENTICESHIP">APPRENTICESHIP</option>
          </Select>
          <Select aria-label="Wilayah UMK" value={regency} onChange={(e) => setRegency(e.target.value)}>
            <option value="6172">Singkawang</option>
            <option value="6102">Mempawah</option>
            <option value="6171">Pontianak</option>
            <option value="6104">Ketapang</option>
          </Select>
          <input type="number" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="Gaji pokok" className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
          <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] sm:col-span-2 lg:col-span-5">
            Tambah Karyawan
          </button>
        </form>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input type="month" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs" />
            <button type="button" onClick={() => void runPreview()} className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]">Hitung Preview</button>
            <button type="button" onClick={() => void lockPeriod()} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-strong)] px-3 text-xs">
              <Lock className="size-3.5" aria-hidden="true" /> Kunci Periode
            </button>
          </div>
          {(data?.employees ?? []).map((emp) => (
            <div key={emp.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--border)] pt-2 text-xs">
              <span><strong>{emp.employee_code}</strong> · {emp.full_name} ({emp.employment_type}/{emp.job_grade})</span>
              <span className="font-mono">{rupiah(emp.basic_salary + emp.fixed_allowances)}</span>
            </div>
          ))}
          {(data?.payrollPeriods ?? []).map((p) => (
            <div key={p.period_key} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
              <div className="flex justify-between font-mono">
                <span>{p.period_key} · {p.status}</span>
                <span className="text-[var(--accent)]">THP {rupiah(p.total_take_home)}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">Update: {tanggalJam(p.updated_at)}</p>
            </div>
          ))}
        </div>
      </div>
    </AdminShell>
  );
}
