'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Boxes, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { rupiah } from '../../../src/lib/format';

interface OpsExtSnapshot {
  accountBalances: Array<{
    id: string;
    code: string;
    name: string;
    account_type: string;
    currentBalance: number;
  }>;
  cashClosings: Array<{
    id: string;
    closing_date: string;
    expected_balance: number;
    counted_balance: number;
    variance: number;
    variance_note: string;
  }>;
  assets: Array<{
    id: string;
    asset_code: string;
    name: string;
    status: string;
    location: string;
    hourly_rate: number;
  }>;
  maintenanceTickets: Array<{
    id: string;
    asset_id: string;
    priority: string;
    symptom: string;
    status: string;
  }>;
  stockSummary: Array<{
    id: string;
    name: string;
    unit: string;
    physicalQty: number;
    reservedQty: number;
    availableQty: number;
  }>;
  stockReservations: Array<{
    id: string;
    order_code: string;
    item_name: string;
    reserved_qty: number;
    status: string;
  }>;
  trainingPrograms: Array<{
    id: string;
    code: string;
    title: string;
    target_level: string;
    duration_hours: number;
  }>;
  competencies: Array<{
    id: string;
    employee_id: string;
    competency_name: string;
    level: string;
  }>;
}

export default function AdminAsetTrainingPage() {
  const [data, setData] = useState<OpsExtSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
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
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/ops-ext', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as Partial<OpsExtSnapshot> & {
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData({
        accountBalances: Array.isArray(json.accountBalances) ? json.accountBalances : [],
        cashClosings: Array.isArray(json.cashClosings) ? json.cashClosings : [],
        assets: Array.isArray(json.assets) ? json.assets : [],
        maintenanceTickets: Array.isArray(json.maintenanceTickets) ? json.maintenanceTickets : [],
        stockSummary: Array.isArray(json.stockSummary) ? json.stockSummary : [],
        stockReservations: Array.isArray(json.stockReservations) ? json.stockReservations : [],
        trainingPrograms: Array.isArray(json.trainingPrograms) ? json.trainingPrograms : [],
        competencies: Array.isArray(json.competencies) ? json.competencies : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data operasional lanjutan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitAction = async (
    payload: Record<string, unknown>,
    okMsg: string,
    onSuccess?: () => void,
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/ops-ext', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menyimpan data.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan.');
      setNotice(okMsg);
      onSuccess?.();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <NextAdminShell title="Kas, Aset, Reservasi & Training">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
              <Boxes className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Kas, Aset Mesin, Reservasi Stok &amp; Training
            </h1>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Fondasi operasional lanjutan Blueprint v4 (Migrasi 0021).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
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

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">Akun Kas &amp; Bank</h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                placeholder="Kode (KAS1)"
                className="oc-input h-10 min-w-[110px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <input
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="Nama akun"
                className="oc-input h-10 min-w-[140px] flex-1 rounded-[4px] px-3 text-xs"
              />
              <button
                type="button"
                disabled={busy || !accCode || !accName}
                onClick={() =>
                  void submitAction(
                    {
                      kind: 'cash_account',
                      code: accCode,
                      name: accName,
                      accountType: 'cash',
                      openingBalance: 0,
                    },
                    'Akun kas dibuat.',
                    () => {
                      setAccCode('');
                      setAccName('');
                    },
                  )
                }
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {(data?.accountBalances ?? []).length === 0 ? (
                <p className="text-[var(--v2-text-faint)]">
                  {loading ? 'Memuat akun kas…' : 'Belum ada akun kas terdaftar.'}
                </p>
              ) : (
                (data?.accountBalances ?? []).map((a) => (
                  <div
                    key={a.id}
                    className="flex justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2"
                  >
                    <span className="font-mono text-[var(--v2-text-base)]">
                      {a.code} — {a.name}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-accent)]">
                      {rupiah(a.currentBalance)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Aset &amp; Mesin Produksi
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder="Kode (MCH-1)"
                className="oc-input h-10 min-w-[110px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <input
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                placeholder="Nama mesin"
                className="oc-input h-10 min-w-[140px] flex-1 rounded-[4px] px-3 text-xs"
              />
              <button
                type="button"
                disabled={busy || !assetCode || !assetName}
                onClick={() =>
                  void submitAction(
                    {
                      kind: 'asset',
                      assetCode,
                      name: assetName,
                      machineType: 'printer',
                      hourlyRate: 0,
                    },
                    'Aset mesin ditambahkan.',
                    () => {
                      setAssetCode('');
                      setAssetName('');
                    },
                  )
                }
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {(data?.assets ?? []).length === 0 ? (
                <p className="text-[var(--v2-text-faint)]">
                  {loading ? 'Memuat aset mesin…' : 'Belum ada aset mesin terdaftar.'}
                </p>
              ) : (
                (data?.assets ?? []).map((a) => (
                  <div
                    key={a.id}
                    className="flex justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2"
                  >
                    <span className="font-mono text-[var(--v2-text-base)]">
                      {a.asset_code} — {a.name}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                      {a.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Stok Tersedia (Fisik − Reservasi)
            </h2>
            <div className="space-y-1.5 text-xs">
              {(data?.stockSummary ?? []).length === 0 ? (
                <p className="text-[var(--v2-text-faint)]">
                  {loading ? 'Memuat ringkasan stok…' : 'Belum ada item inventaris.'}
                </p>
              ) : (
                (data?.stockSummary ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2"
                  >
                    <span className="text-[var(--v2-text-base)]">{item.name}</span>
                    <span className="font-mono tabular-nums text-[var(--v2-text-muted)]">
                      {item.availableQty} / {item.physicalQty} {item.unit} (resv {item.reservedQty})
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="oc-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Program Training &amp; Kompetensi
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={trnCode}
                onChange={(e) => setTrnCode(e.target.value)}
                placeholder="Kode (TRN-1)"
                className="oc-input h-10 min-w-[110px] flex-1 rounded-[4px] px-3 font-mono text-xs"
              />
              <input
                value={trnTitle}
                onChange={(e) => setTrnTitle(e.target.value)}
                placeholder="Judul program"
                className="oc-input h-10 min-w-[140px] flex-1 rounded-[4px] px-3 text-xs"
              />
              <button
                type="button"
                disabled={busy || !trnCode || trnTitle.trim().length < 3}
                onClick={() =>
                  void submitAction(
                    {
                      kind: 'training',
                      code: trnCode,
                      title: trnTitle,
                      department: 'Produksi',
                      duration_hours: 4,
                      target_level: 'L2',
                    },
                    'Program training ditambahkan.',
                    () => {
                      setTrnCode('');
                      setTrnTitle('');
                    },
                  )
                }
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {(data?.trainingPrograms ?? []).length === 0 ? (
                <p className="text-[var(--v2-text-faint)]">
                  {loading ? 'Memuat program training…' : 'Belum ada program training terdaftar.'}
                </p>
              ) : (
                (data?.trainingPrograms ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2"
                  >
                    <span className="font-mono text-[var(--v2-text-base)]">
                      {p.code} — {p.title}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--v2-text-faint)]">
                      Target {p.target_level} · {p.duration_hours}j
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
