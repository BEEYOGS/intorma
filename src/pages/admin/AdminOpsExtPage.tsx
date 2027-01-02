import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, RefreshCw } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
import { DatePicker } from '../../components/ui/DatePicker';
import { adminFetch } from '../../lib/api';
import { useApp } from '../../lib/router';
import { rupiah } from '../../lib/format';

interface OpsExtData {
  accountBalances: Array<{ id: string; code: string; name: string; account_type: string; currentBalance: number }>;
  cashClosings: Array<{ id: string; closing_date: string; expected_balance: number; counted_balance: number; variance: number; variance_note: string }>;
  assets: Array<{ id: string; asset_code: string; name: string; status: string; location: string; hourly_rate: number }>;
  maintenanceTickets: Array<{ id: string; asset_id: string; priority: string; symptom: string; status: string }>;
  stockSummary: Array<{ id: string; name: string; unit: string; physicalQty: number; reservedQty: number; availableQty: number }>;
  stockReservations: Array<{ id: string; order_code: string; item_name: string; reserved_qty: number; status: string }>;
  trainingPrograms: Array<{ id: string; code: string; title: string; target_level: string; duration_hours: number }>;
  competencies: Array<{ id: string; employee_id: string; competency_name: string; level: string }>;
}

type ExtTab = 'kas' | 'aset' | 'reservasi' | 'training';

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  cash: 'Kas tunai',
  petty_cash: 'Kas kecil',
  bank: 'Rekening bank',
  gateway: 'Saldo gateway bayar',
};

export function AdminOpsExtPage() {
  const { navigate } = useApp();
  const [data, setData] = useState<OpsExtData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<ExtTab>('kas');

  // Cash & closing & job cost state
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'cash' | 'petty_cash' | 'bank' | 'gateway'>('cash');
  const [accOpening, setAccOpening] = useState('0');
  const [txAccId, setTxAccId] = useState('');
  const [txType, setTxType] = useState<'in' | 'out'>('in');
  const [txCat, setTxCat] = useState('operasional');
  const [txAmount, setTxAmount] = useState('');
  const [closeAccId, setCloseAccId] = useState('');
  const [closeDate, setCloseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [countedBal, setCountedBal] = useState('0');
  const [varianceNote, setVarianceNote] = useState('');
  const [jcOrder, setJcOrder] = useState('');
  const [jcType, setJcType] = useState<'material' | 'ink' | 'machine' | 'labor' | 'finishing' | 'packaging' | 'rework' | 'overhead'>('material');
  const [jcAmount, setJcAmount] = useState('');
  const [jcConf, setJcConf] = useState<'estimated' | 'partial_actual' | 'actual_complete'>('actual_complete');

  // Asset & maintenance state
  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetRate, setAssetRate] = useState('0');
  const [mtAssetId, setMtAssetId] = useState('');
  const [mtPriority, setMtPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [mtSymptom, setMtSymptom] = useState('');

  // Stock reservation state
  const [resOrder, setResOrder] = useState('');
  const [resItemId, setResItemId] = useState('');
  const [resQty, setResQty] = useState('1');

  // Training & competency state
  const [trnCode, setTrnCode] = useState('');
  const [trnTitle, setTrnTitle] = useState('');
  const [trnLevel, setTrnLevel] = useState<'L1' | 'L2' | 'L3' | 'L4'>('L2');
  const [compEmpId, setCompEmpId] = useState('');
  const [compName, setCompName] = useState('');
  const [compLevel, setCompLevel] = useState<'L0' | 'L1' | 'L2' | 'L3' | 'L4'>('L2');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/ops-ext', undefined, () => navigate('/admin/login'));
      if (res.status === 401) return;
      const json = (await res.json().catch(() => ({}))) as OpsExtData & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat (${res.status}).`);
      setData(json);
      const firstAcc = json.accountBalances[0]?.id ?? '';
      if (firstAcc) {
        setTxAccId((v) => v || firstAcc);
        setCloseAccId((v) => v || firstAcc);
      }
      const firstAsset = json.assets[0]?.id ?? '';
      if (firstAsset) setMtAssetId((v) => v || firstAsset);
      const firstStock = json.stockSummary[0]?.id ?? '';
      if (firstStock) setResItemId((v) => v || firstStock);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat operasional lanjutan.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (url: string, method: 'POST' | 'PATCH', body: unknown, okMsg: string, onOk?: () => void) => {
    setError('');
    setNotice('');
    const res = await adminFetch(url, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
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

  const tabs: Array<{ id: ExtTab; label: string }> = [
    { id: 'kas', label: `Kas & Costing (${data?.accountBalances?.length ?? 0})` },
    { id: 'aset', label: `Aset & Maintenance (${data?.assets?.length ?? 0})` },
    { id: 'reservasi', label: `Reservasi Stok (${data?.stockReservations?.length ?? 0})` },
    { id: 'training', label: `Training & Kompetensi (${data?.trainingPrograms?.length ?? 0})` },
  ];

  return (
    <AdminShell active="aset-training" title="Kas, Aset & Training">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Boxes className="size-5 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Kas, Aset Mesin, Reservasi Stok &amp; Training
            </h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Tutup kas harian beralasan, pantau jadwal perawatan mesin, dan reservasi bahan sebelum cetak.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat Ulang
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Modul Kas Aset Training">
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

        {tab === 'kas' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/cash/accounts', 'POST', { code: accCode, name: accName, accountType: accType, openingBalance: Math.max(0, Number.parseInt(accOpening, 10) || 0) }, `Akun kas ${accName} dibuat.`, () => { setAccCode(''); setAccName(''); });
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Buat Akun Kas / Bank</h3>
              <input required value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="Kode (KAS1)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Nama akun" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Tipe akun" value={accType} onChange={(e) => setAccType(e.target.value as typeof accType)}>
                <option value="cash">Kas tunai</option>
                <option value="petty_cash">Kas kecil</option>
                <option value="bank">Rekening bank</option>
                <option value="gateway">Saldo gateway bayar</option>
              </Select>
              <input type="number" min={0} value={accOpening} onChange={(e) => setAccOpening(e.target.value)} placeholder="Saldo awal" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2">Tambah Akun</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/cash/transactions', 'POST', { accountId: txAccId, txType, category: txCat, amount: Math.max(1, Number.parseInt(txAmount, 10) || 0) }, 'Transaksi kas append-only dicatat.', () => setTxAmount(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Catat Arus Kas</h3>
              <Select aria-label="Akun transaksi" value={txAccId} onChange={(e) => setTxAccId(e.target.value)}>
                {(data?.accountBalances ?? []).map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
              </Select>
              <Select aria-label="Arah transaksi" value={txType} onChange={(e) => setTxType(e.target.value as typeof txType)}>
                <option value="in">Kas masuk</option>
                <option value="out">Kas keluar</option>
              </Select>
              <input required value={txCat} onChange={(e) => setTxCat(e.target.value)} placeholder="Kategori" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input required type="number" min={1} value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="Nominal (Rp)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button disabled={!txAccId} type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50 sm:col-span-2">Catat Transaksi</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/cash/close', 'POST', { accountId: closeAccId, closingDate: closeDate, countedBalance: Math.max(0, Number.parseInt(countedBal, 10) || 0), varianceNote }, 'Tutup kas harian disimpan.', () => setVarianceNote(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Tutup Kas Harian</h3>
              <Select aria-label="Akun tutup kas" value={closeAccId} onChange={(e) => setCloseAccId(e.target.value)}>
                {(data?.accountBalances ?? []).map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
              </Select>
              <DatePicker aria-label="Tanggal tutup kas" value={closeDate} clearable={false} onChange={setCloseDate} />
              <input type="number" min={0} value={countedBal} onChange={(e) => setCountedBal(e.target.value)} placeholder="Saldo hitung fisik" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input value={varianceNote} onChange={(e) => setVarianceNote(e.target.value)} placeholder="Catatan selisih (wajib bila ≠ 0)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button disabled={!closeAccId} type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold disabled:opacity-50 sm:col-span-2">Tutup Kas</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/job-costs', 'POST', { orderCode: jcOrder, costType: jcType, amount: Math.max(0, Number.parseInt(jcAmount, 10) || 0), confidence: jcConf }, `Job cost ${jcOrder} dicatat.`, () => setJcAmount(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Catat Job Costing</h3>
              <input required value={jcOrder} onChange={(e) => setJcOrder(e.target.value)} placeholder="Kode order (INT-...)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <Select aria-label="Tipe biaya" value={jcType} onChange={(e) => setJcType(e.target.value as typeof jcType)}>
                <option value="material">Bahan baku</option>
                <option value="ink">Tinta</option>
                <option value="machine">Biaya mesin</option>
                <option value="labor">Tenaga kerja</option>
                <option value="finishing">Finishing</option>
                <option value="packaging">Pengemasan</option>
                <option value="rework">Cetak ulang (rework)</option>
                <option value="overhead">Overhead</option>
              </Select>
              <input required type="number" min={0} value={jcAmount} onChange={(e) => setJcAmount(e.target.value)} placeholder="Biaya (Rp)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Tingkat keyakinan" value={jcConf} onChange={(e) => setJcConf(e.target.value as typeof jcConf)}>
                <option value="estimated">Estimasi awal</option>
                <option value="partial_actual">Sebagian aktual</option>
                <option value="actual_complete">Aktual lengkap</option>
              </Select>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold sm:col-span-2">Simpan Biaya</button>
            </form>

            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs lg:col-span-2">
              <h3 className="font-semibold">Saldo Akun Kas &amp; Riwayat Tutup Kas</h3>
              {(data?.accountBalances ?? []).map((a) => (
                <div key={a.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 font-mono"><span>{a.code} — {a.name} ({ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type})</span><span>{rupiah(a.currentBalance)}</span></div>
              ))}
              {(data?.cashClosings ?? []).slice(0, 6).map((c) => (
                <div key={c.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 font-mono text-[var(--v2-text-muted)]">
                  <span>Tutup {c.closing_date} · Hitung {rupiah(c.counted_balance)}</span>
                  <span>Selisih {rupiah(c.variance)}{c.variance_note ? ` (${c.variance_note})` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'aset' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/assets', 'POST', { assetCode, name: assetName, hourlyRate: Math.max(0, Number.parseInt(assetRate, 10) || 0) }, `Aset ${assetName} didaftarkan.`, () => { setAssetCode(''); setAssetName(''); });
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Daftarkan Aset / Mesin</h3>
              <input required value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="Kode (UV-01)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <input required value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Nama mesin" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <input type="number" min={0} value={assetRate} onChange={(e) => setAssetRate(e.target.value)} placeholder="Tarif/jam (Rp)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs sm:col-span-2" />
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] sm:col-span-2">Simpan Aset</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/maintenance', 'POST', { assetId: mtAssetId, priority: mtPriority, symptom: mtSymptom }, 'Tiket maintenance dibuka (aset ditandai maintenance/broken).', () => setMtSymptom(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Buka Tiket Maintenance</h3>
              <Select aria-label="Pilih aset" value={mtAssetId} onChange={(e) => setMtAssetId(e.target.value)}>
                {(data?.assets ?? []).map((a) => <option key={a.id} value={a.id}>{a.asset_code} — {a.name}</option>)}
              </Select>
              <Select aria-label="Prioritas" value={mtPriority} onChange={(e) => setMtPriority(e.target.value as typeof mtPriority)}>
                <option value="low">Rendah</option>
                <option value="medium">Sedang</option>
                <option value="high">Tinggi</option>
                <option value="critical">Kritis</option>
              </Select>
              <input required minLength={4} value={mtSymptom} onChange={(e) => setMtSymptom(e.target.value)} placeholder="Gejala kerusakan" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs sm:col-span-2" />
              <button disabled={!mtAssetId} type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-warning-border)] px-4 text-xs font-semibold text-[var(--v2-warning-fg)] disabled:opacity-50 sm:col-span-2">Buka Tiket</button>
            </form>

            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs lg:col-span-2">
              <h3 className="font-semibold">Daftar Aset &amp; Tiket Maintenance</h3>
              {(data?.assets ?? []).map((a) => (
                <div key={a.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 font-mono"><span>{a.asset_code} — {a.name}</span><span>{a.status}</span></div>
              ))}
              {(data?.maintenanceTickets ?? []).slice(0, 8).map((t) => (
                <div key={t.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 text-[var(--v2-warning-fg)]"><span>[{t.priority}] {t.symptom}</span><span className="font-mono">{t.status}</span></div>
              ))}
            </div>
          </div>
        )}

        {tab === 'reservasi' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/reservations', 'POST', { orderCode: resOrder, inventoryItemId: resItemId, qty: Math.max(0.01, Number(resQty) || 1) }, `Stok direservasi untuk ${resOrder}.`, () => setResOrder(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-4"
            >
              <input required value={resOrder} onChange={(e) => setResOrder(e.target.value)} placeholder="Kode order (INT-...)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <Select aria-label="Item inventaris" value={resItemId} onChange={(e) => setResItemId(e.target.value)}>
                {(data?.stockSummary ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} (sisa {s.availableQty} {s.unit})</option>)}
              </Select>
              <input type="number" step="0.1" min="0.1" value={resQty} onChange={(e) => setResQty(e.target.value)} placeholder="Qty" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <button disabled={!resItemId} type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)] disabled:opacity-50">Reservasi Stok</button>
            </form>
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              <h3 className="font-semibold">Ringkasan Stok (Fisik − Reservasi)</h3>
              {(data?.stockSummary ?? []).map((s) => (
                <div key={s.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 font-mono"><span>{s.name}</span><span>tersedia {s.availableQty} / fisik {s.physicalQty} {s.unit} (direservasi {s.reservedQty})</span></div>
              ))}
              <h3 className="pt-3 font-semibold">Reservasi Aktif</h3>
              {(data?.stockReservations ?? []).map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2 font-mono">
                  <span>{r.order_code} · {r.item_name} ×{r.reserved_qty} ({r.status})</span>
                  {r.status === 'reserved' && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void send(`/api/admin/ops-ext/reservations/${encodeURIComponent(r.id)}`, 'PATCH', { status: 'consumed' }, 'Reservasi ditandai terpakai.')} className="min-h-9 cursor-pointer rounded border border-[var(--v2-success-border)] px-2.5 text-[11px] text-[var(--v2-success-fg)]">Pakai</button>
                      <button type="button" onClick={() => void send(`/api/admin/ops-ext/reservations/${encodeURIComponent(r.id)}`, 'PATCH', { status: 'released' }, 'Reservasi dilepas kembali ke stok.')} className="min-h-9 cursor-pointer rounded border border-[var(--v2-border-strong)] px-2.5 text-[11px]">Lepas</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'training' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/training', 'POST', { code: trnCode, title: trnTitle, target_level: trnLevel }, `Program ${trnTitle} dibuat.`, () => { setTrnCode(''); setTrnTitle(''); });
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Buat Program Training</h3>
              <input required value={trnCode} onChange={(e) => setTrnCode(e.target.value)} placeholder="Kode (TRN-UV)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <input required value={trnTitle} onChange={(e) => setTrnTitle(e.target.value)} placeholder="Judul training" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Target level" value={trnLevel} onChange={(e) => setTrnLevel(e.target.value as typeof trnLevel)}>
                <option value="L1">L1</option>
                <option value="L2">L2</option>
                <option value="L3">L3</option>
                <option value="L4">L4</option>
              </Select>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]">Simpan Program</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send('/api/admin/ops-ext/competencies', 'POST', { employee_id: compEmpId, competency_name: compName, level: compLevel }, `Kompetensi ${compName} (${compLevel}) dicatat.`, () => setCompName(''));
              }}
              className="grid gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:grid-cols-2"
            >
              <h3 className="text-sm font-semibold sm:col-span-2">Asesmen Kompetensi (L0–L4)</h3>
              <input required value={compEmpId} onChange={(e) => setCompEmpId(e.target.value)} placeholder="ID / Kode karyawan" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs font-mono" />
              <input required value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Kompetensi (Operator UV)" className="min-h-11 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3 text-xs" />
              <Select aria-label="Level kompetensi" value={compLevel} onChange={(e) => setCompLevel(e.target.value as typeof compLevel)}>
                <option value="L0">L0</option>
                <option value="L1">L1</option>
                <option value="L2">L2</option>
                <option value="L3">L3</option>
                <option value="L4">L4</option>
              </Select>
              <button type="submit" className="min-h-11 cursor-pointer rounded-md border border-[var(--v2-border-strong)] px-4 text-xs font-semibold">Simpan Asesmen</button>
            </form>

            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs lg:col-span-2">
              <h3 className="font-semibold">Program &amp; Kompetensi Tercatat</h3>
              {(data?.trainingPrograms ?? []).map((p) => (
                <div key={p.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 font-mono"><span>{p.code} — {p.title} ({p.duration_hours} jam)</span><span>target {p.target_level}</span></div>
              ))}
              {(data?.competencies ?? []).map((c) => (
                <div key={c.id} className="flex justify-between border-t border-[var(--v2-border-base)] pt-2 font-mono text-[var(--v2-text-muted)]"><span>{c.employee_id} · {c.competency_name}</span><span>{c.level}</span></div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
