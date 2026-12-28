import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, RefreshCw } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { getAdminToken } from '../../lib/api';
import { rupiah } from '../../lib/format';

interface OpsExtData {
  accountBalances: Array<{ id: string; code: string; name: string; currentBalance: number }>;
  assets: Array<{ id: string; asset_code: string; name: string; status: string }>;
  stockSummary: Array<{ id: string; name: string; unit: string; physicalQty: number; reservedQty: number; availableQty: number }>;
  trainingPrograms: Array<{ id: string; code: string; title: string; target_level: string; duration_hours: number }>;
}

export function AdminOpsExtPage() {
  const [data, setData] = useState<OpsExtData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops-ext', { headers: { authorization: `Bearer ${getAdminToken()}` } });
      const json = (await res.json().catch(() => ({}))) as OpsExtData & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat operasional lanjutan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminShell active="aset-training" title="Kas, Aset & Training">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Boxes className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Kas, Aset Mesin, Reservasi Stok &amp; Training
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Data langsung dari modul Migrasi 0021.</p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-2">
            <h3 className="font-semibold">Akun Kas &amp; Bank</h3>
            {(data?.accountBalances ?? []).map((a) => (
              <div key={a.id} className="flex justify-between font-mono"><span>{a.code} — {a.name}</span><span>{rupiah(a.currentBalance)}</span></div>
            ))}
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-2">
            <h3 className="font-semibold">Aset &amp; Mesin</h3>
            {(data?.assets ?? []).map((a) => (
              <div key={a.id} className="flex justify-between font-mono"><span>{a.asset_code} — {a.name}</span><span>{a.status}</span></div>
            ))}
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-2">
            <h3 className="font-semibold">Stok Tersedia (Fisik − Reservasi)</h3>
            {(data?.stockSummary ?? []).map((s) => (
              <div key={s.id} className="flex justify-between font-mono"><span>{s.name}</span><span>{s.availableQty}/{s.physicalQty} {s.unit}</span></div>
            ))}
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-2">
            <h3 className="font-semibold">Program Training</h3>
            {(data?.trainingPrograms ?? []).map((p) => (
              <div key={p.id} className="flex justify-between font-mono"><span>{p.code} — {p.title}</span><span>{p.target_level}</span></div>
            ))}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
