'use client';

import { useCallback, useEffect, useState } from 'react';
import { Boxes, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { rupiah } from '../../../src/lib/format';

interface OpsExtSnapshot {
  accountBalances: Array<{ id: string; code: string; name: string; account_type: string; currentBalance: number }>;
  cashClosings: Array<{ id: string; closing_date: string; expected_balance: number; counted_balance: number; variance: number; variance_note: string }>;
  assets: Array<{ id: string; asset_code: string; name: string; status: string; location: string; hourly_rate: number }>;
  maintenanceTickets: Array<{ id: string; asset_id: string; priority: string; symptom: string; status: string }>;
  stockSummary: Array<{ id: string; name: string; unit: string; physicalQty: number; reservedQty: number; availableQty: number }>;
  stockReservations: Array<{ id: string; order_code: string; item_name: string; reserved_qty: number; status: string }>;
  trainingPrograms: Array<{ id: string; code: string; title: string; target_level: string; duration_hours: number }>;
  competencies: Array<{ id: string; employee_id: string; competency_name: string; level: string }>;
}

export default function AdminAsetTrainingPage() {
  const [data, setData] = useState<OpsExtSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [trnCode, setTrnCode] = useState('');
  const [trnTitle, setTrnTitle] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ops-ext', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as OpsExtSnapshot & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data operasional lanjutan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setError('');
    setNotice('');
    const res = await fetch('/api/admin/ops-ext', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getNextAdminToken()}` },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menyimpan.');
      return;
    }
    setNotice(okMsg);
    await load();
  };

  return (
    <NextAdminShell title="Kas, Aset, Reservasi & Training">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Boxes className="size-5 text-[var(--accent)]" aria-hidden="true" />
              Kas, Aset Mesin, Reservasi Stok &amp; Training
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Fondasi operasional lanjutan Blueprint v4 (Migrasi 0021).
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-xs font-medium">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang
          </button>
        </div>

        {notice && <p role="status" className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
        {error && <p role="alert" className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Akun Kas &amp; Bank</h2>
            <div className="flex flex-wrap gap-2">
              <input value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="Kode (KAS1)" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Nama akun" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <button
                type="button"
                disabled={!accCode || !accName}
                onClick={() => void submitAction({ kind: 'cash_account', code: accCode, name: accName, accountType: 'cash', openingBalance: 0 }, 'Akun kas dibuat.')}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {(data?.accountBalances ?? []).map((a) => (
                <div key={a.id} className="flex justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
                  <span className="font-mono">{a.code} — {a.name}</span>
                  <span className="font-mono font-semibold text-[var(--accent)]">{rupiah(a.currentBalance)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Aset &amp; Mesin Produksi</h2>
            <div className="flex flex-wrap gap-2">
              <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="Kode (MCH-1)" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <input value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Nama mesin" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <button
                type="button"
                disabled={!assetCode || !assetName}
                onClick={() => void submitAction({ kind: 'asset', assetCode, name: assetName, machineType: 'printer', hourlyRate: 0 }, 'Aset mesin ditambahkan.')}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {(data?.assets ?? []).map((a) => (
                <div key={a.id} className="flex justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
                  <span className="font-mono">{a.asset_code} — {a.name}</span>
                  <span className="font-mono uppercase text-[var(--text-muted)]">{a.status}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Stok Tersedia (Fisik − Reservasi)</h2>
            <div className="space-y-2 text-xs">
              {(data?.stockSummary ?? []).length === 0 ? (
                <p className="text-[var(--text-muted)]">Belum ada item inventaris.</p>
              ) : (
                (data?.stockSummary ?? []).map((item) => (
                  <div key={item.id} className="flex justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
                    <span>{item.name}</span>
                    <span className="font-mono">{item.availableQty} / {item.physicalQty} {item.unit} (resv {item.reservedQty})</span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-base font-semibold">Program Training &amp; Kompetensi</h2>
            <div className="flex flex-wrap gap-2">
              <input value={trnCode} onChange={(e) => setTrnCode(e.target.value)} placeholder="Kode (TRN-1)" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <input value={trnTitle} onChange={(e) => setTrnTitle(e.target.value)} placeholder="Judul program" className="min-h-11 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs" />
              <button
                type="button"
                disabled={!trnCode || trnTitle.trim().length < 3}
                onClick={() => void submitAction({ kind: 'training', code: trnCode, title: trnTitle, department: 'Produksi', duration_hours: 4, target_level: 'L2' }, 'Program training ditambahkan.')}
                className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {(data?.trainingPrograms ?? []).map((p) => (
                <div key={p.id} className="flex justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
                  <span className="font-mono">{p.code} — {p.title}</span>
                  <span className="font-mono text-[var(--text-muted)]">Target {p.target_level} · {p.duration_hours}j</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
