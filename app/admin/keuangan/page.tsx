'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { analyzeExpenseRatio } from '../../../src/lib/expense-ratio';
import { estimateStockDaysLeft } from '../../../src/lib/stock-turnover';
import { roundPrettyPrice } from '../../../src/lib/price-tier';
import { checkPaperGrain } from '../../../src/lib/paper-grain';
import { addStudioWorkdays } from '../../../src/lib/workday-eta';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminKeuanganPage() {
  const [rev, setRev] = useState('25000000');
  const [mat, setMat] = useState('10000000');
  const [pay, setPay] = useState('6500000');
  const [ovh, setOvh] = useState('3000000');

  const [stock, setStock] = useState('18');
  const [dailyUse, setDailyUse] = useState('3');

  const [rawPrice, setRawPrice] = useState('17350');
  const [step, setStep] = useState<'500' | '1000' | '5000'>('1000');

  const [grainAxis, setGrainAxis] = useState<'width' | 'height'>('height');
  const [foldAxis, setFoldAxis] = useState<'width' | 'height'>('height');

  const [workdays, setWorkdays] = useState('3');

  const exp = useMemo(
    () => analyzeExpenseRatio({ revenue: Number(rev) || 0, materialCost: Number(mat) || 0, payrollCost: Number(pay) || 0, overheadCost: Number(ovh) || 0 }),
    [rev, mat, pay, ovh],
  );
  const doi = useMemo(() => estimateStockDaysLeft(Number(stock) || 0, Number(dailyUse) || 0), [stock, dailyUse]);
  const pretty = useMemo(() => roundPrettyPrice(Number(rawPrice) || 0, Number(step) as 500 | 1000 | 5000), [rawPrice, step]);
  const grain = useMemo(() => checkPaperGrain({ sheetWidthCm: 32, sheetHeightCm: 48, grainAxis, foldAxis }), [grainAxis, foldAxis]);
  const etaDate = useMemo(() => addStudioWorkdays(new Date(), Number(workdays) || 0), [workdays]);

  return (
    <NextAdminShell title="Kesehatan Keuangan">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Rasio Keuangan, Stok Habis &amp; Pembulatan Harga</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pantau laba bersih bulanan, sisa hari stok bahan, pembulatan harga katalog, arah serat kertas, dan tanggal selesai hari kerja.
          </p>
        </div>

        <section className="card grid gap-6 p-6 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[var(--text-muted)]">Omzet (Rp)<input type="text" inputMode="numeric" value={formatIdInput(rev)} onChange={(e) => setRev(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Biaya Bahan<input type="text" inputMode="numeric" value={formatIdInput(mat)} onChange={(e) => setMat(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Gaji / Upah<input type="text" inputMode="numeric" value={formatIdInput(pay)} onChange={(e) => setPay(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Sewa / Listrik / Lain<input type="text" inputMode="numeric" value={formatIdInput(ovh)} onChange={(e) => setOvh(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)]" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total Pengeluaran</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{rupiah(exp.totalExpense)}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Laba Bersih</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(exp.netProfit)}</p>
            </div>
            <div className="col-span-2 border-t border-[var(--border)] pt-3 text-sm">
              <span className={`font-mono font-semibold ${exp.health === 'SEHAT' ? 'text-[var(--success-fg)]' : exp.health === 'WASPADA' ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`}>
                {exp.health} · Net Margin {exp.netMarginPercent}%
              </span>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Estimasi Hari Stok Habis</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Stok Tersedia<input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Pakai / Hari<input type="number" min={0} value={dailyUse} onChange={(e) => setDailyUse(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <span className="font-mono text-sm">Cukup untuk <strong>{doi.daysLeft} hari</strong></span>
              <span className={`font-mono text-sm font-semibold ${doi.alert === 'KRITIS' ? 'text-[var(--danger-fg)]' : doi.alert === 'SIAGA' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>{doi.alert}</span>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Pembulatan Harga Cantik</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Harga Mentah (Rp)<input type="text" inputMode="numeric" value={formatIdInput(rawPrice)} onChange={(e) => setRawPrice(digitsOnly(e.target.value))} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)]" /></label>
              <div>
                <span className="mb-1 block text-xs text-[var(--text-muted)]">Kelipatan</span>
                <Select aria-label="Kelipatan pembulatan" value={step} onChange={(e) => setStep(e.target.value as '500' | '1000' | '5000')}>
                  <option value="500">Rp500</option>
                  <option value="1000">Rp1.000</option>
                  <option value="5000">Rp5.000</option>
                </Select>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-center">
              <p className="font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(pretty)}</p>
            </div>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Arah Serat Kertas (Anti-Retak)</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Arah Serat</span><Select aria-label="Arah serat" value={grainAxis} onChange={(e) => setGrainAxis(e.target.value as 'width' | 'height')}><option value="height">Vertikal (Tinggi)</option><option value="width">Horizontal (Lebar)</option></Select></div>
              <div><span className="mb-1 block text-xs text-[var(--text-muted)]">Arah Lipat</span><Select aria-label="Arah lipat" value={foldAxis} onChange={(e) => setFoldAxis(e.target.value as 'width' | 'height')}><option value="height">Vertikal (Tinggi)</option><option value="width">Horizontal (Lebar)</option></Select></div>
            </div>
            <p className={`text-xs font-medium ${grain.aligned ? 'text-[var(--success-fg)]' : 'text-[var(--warning-fg)]'}`}>{grain.advice}</p>
          </section>

          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">5. Tanggal Selesai Hari Kerja</h2>
            <label className="block text-xs text-[var(--text-muted)]">Estimasi Hari Kerja (lewati Minggu)<input type="number" min={0} value={workdays} onChange={(e) => setWorkdays(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-center">
              <p className="font-mono text-lg font-semibold text-[var(--accent)]">
                {etaDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
