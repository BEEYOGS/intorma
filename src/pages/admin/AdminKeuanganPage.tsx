import { useMemo, useState } from 'react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Select } from '../../components/ui/Input';
import { analyzeExpenseRatio } from '../../lib/expense-ratio';
import { estimateStockDaysLeft } from '../../lib/stock-turnover';
import { roundPrettyPrice } from '../../lib/price-tier';
import { checkPaperGrain } from '../../lib/paper-grain';
import { addStudioWorkdays } from '../../lib/workday-eta';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function AdminKeuanganPage() {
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
    () =>
      analyzeExpenseRatio({
        revenue: Number(rev) || 0,
        materialCost: Number(mat) || 0,
        payrollCost: Number(pay) || 0,
        overheadCost: Number(ovh) || 0,
      }),
    [rev, mat, pay, ovh],
  );
  const doi = useMemo(
    () => estimateStockDaysLeft(Number(stock) || 0, Number(dailyUse) || 0),
    [stock, dailyUse],
  );
  const pretty = useMemo(
    () => roundPrettyPrice(Number(rawPrice) || 0, Number(step) as 500 | 1000 | 5000),
    [rawPrice, step],
  );
  const grain = useMemo(
    () => checkPaperGrain({ sheetWidthCm: 32, sheetHeightCm: 48, grainAxis, foldAxis }),
    [grainAxis, foldAxis],
  );
  const etaDate = useMemo(() => addStudioWorkdays(new Date(), Number(workdays) || 0), [workdays]);

  return (
    <AdminShell active="keuangan" title="Kesehatan Keuangan">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Rasio Keuangan, Stok Habis &amp; Pembulatan Harga
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Pantau laba bersih bulanan, sisa hari stok bahan, pembulatan harga katalog, arah serat kertas, dan tanggal selesai hari kerja.
          </p>
        </div>

        <section className="oc-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            1. Rasio Keuangan &amp; Laba Bersih
          </h2>
          <div className="grid gap-5 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Omzet (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(rev)}
                onChange={(e) => setRev(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Biaya Bahan (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(mat)}
                onChange={(e) => setMat(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Gaji / Upah (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(pay)}
                onChange={(e) => setPay(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Sewa / Listrik / Lain (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(ovh)}
                onChange={(e) => setOvh(digitsOnly(e.target.value))}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Total Pengeluaran
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(exp.totalExpense)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Laba Bersih
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(exp.netProfit)}
              </p>
            </div>
            <div className="col-span-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3 text-sm">
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  exp.health === 'SEHAT'
                    ? 'text-[var(--v2-success-fg)]'
                    : exp.health === 'WASPADA'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-danger-fg)]'
                }`}
              >
                {exp.health} · Net Margin {exp.netMarginPercent}%
              </span>
            </div>
          </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Estimasi Hari Stok Habis
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Stok Tersedia
                <input
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Pakai / Hari
                <input
                  type="number"
                  min={0}
                  value={dailyUse}
                  onChange={(e) => setDailyUse(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <span className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                Cukup untuk <strong className="text-[var(--v2-text-base)]">{doi.daysLeft} hari</strong>
              </span>
              <span
                className={`font-mono text-xs font-semibold ${
                  doi.alert === 'KRITIS'
                    ? 'text-[var(--v2-danger-fg)]'
                    : doi.alert === 'SIAGA'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-success-fg)]'
                }`}
              >
                {doi.alert}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Pembulatan Harga Cantik
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga Mentah (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(rawPrice)}
                  onChange={(e) => setRawPrice(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Kelipatan</span>
                <Select
                  aria-label="Kelipatan pembulatan"
                  value={step}
                  onChange={(e) => setStep(e.target.value as '500' | '1000' | '5000')}
                >
                  <option value="500">Rp500</option>
                  <option value="1000">Rp1.000</option>
                  <option value="5000">Rp5.000</option>
                </Select>
              </div>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-center">
              <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(pretty)}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Arah Serat Kertas (Anti-Retak)
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Arah Serat</span>
                <Select
                  aria-label="Arah serat"
                  value={grainAxis}
                  onChange={(e) => setGrainAxis(e.target.value as 'width' | 'height')}
                >
                  <option value="height">Vertikal (Tinggi)</option>
                  <option value="width">Horizontal (Lebar)</option>
                </Select>
              </div>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Arah Lipat</span>
                <Select
                  aria-label="Arah lipat"
                  value={foldAxis}
                  onChange={(e) => setFoldAxis(e.target.value as 'width' | 'height')}
                >
                  <option value="height">Vertikal (Tinggi)</option>
                  <option value="width">Horizontal (Lebar)</option>
                </Select>
              </div>
            </div>
            <p
              className={`text-xs font-medium ${
                grain.aligned ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
              }`}
            >
              {grain.advice}
            </p>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Tanggal Selesai Hari Kerja
            </h2>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Estimasi Hari Kerja (lewati Minggu)
              <input
                type="number"
                min={0}
                value={workdays}
                onChange={(e) => setWorkdays(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-center">
              <p className="font-mono text-base font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {etaDate.toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
