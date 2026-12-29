'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { scheduleProductionLoad } from '../../../src/lib/production-scheduler';
import { predictCustomerChurn } from '../../../src/lib/churn-predictor';
import { computeReorderPlan } from '../../../src/lib/reorder-engine';
import { evaluateOrderRisk } from '../../../src/lib/order-guard';
import { buildExecutiveKpiSnapshot } from '../../../src/lib/kpi-snapshot';
import { optimizeImposition } from '../../../src/lib/imposition-optimizer';
import { rupiah } from '../../../src/lib/format';

export default function AdminHighEnginePage() {
  // Scheduler loads (minutes queued)
  const [lfMin, setLfMin] = useState('620');
  const [a3Min, setA3Min] = useState('340');
  const [plotMin, setPlotMin] = useState('210');

  // Churn predictor
  const [daysAgo, setDaysAgo] = useState('78');
  const [cycleDays, setCycleDays] = useState('30');
  const [complaints, setComplaints] = useState('0');

  // Reorder engine
  const [curStock, setCurStock] = useState('12');
  const [dailyUse, setDailyUse] = useState('3');
  const [leadDays, setLeadDays] = useState('4');

  // Fraud guard
  const [gWa, setGWa] = useState('089617607952');
  const [gPrice, setGPrice] = useState('250000');
  const [gDisc, setGDisc] = useState('10');

  // Imposition optimizer
  const [impW, setImpW] = useState('10');
  const [impH, setImpH] = useState('14.8');
  const [impQty, setImpQty] = useState('200');

  const kpi = useMemo(
    () =>
      buildExecutiveKpiSnapshot({
        revenueCurrent: 38_500_000,
        revenuePrevious: 29_200_000,
        ordersTotal: 142,
        ordersOnTime: 133,
        grossProfit: 17_300_000,
      }),
    [],
  );

  const sched = useMemo(
    () =>
      scheduleProductionLoad([
        { station: 'large_format', queuedMinutes: Number(lfMin) || 0, dailyCapacityMinutes: 480 },
        { station: 'laser_a3', queuedMinutes: Number(a3Min) || 0, dailyCapacityMinutes: 480 },
        { station: 'plotter', queuedMinutes: Number(plotMin) || 0, dailyCapacityMinutes: 420 },
        { station: 'heat_press', queuedMinutes: 180, dailyCapacityMinutes: 420 },
        { station: 'finishing', queuedMinutes: 300, dailyCapacityMinutes: 480 },
      ]),
    [lfMin, a3Min, plotMin],
  );

  const churn = useMemo(
    () =>
      predictCustomerChurn({
        daysSinceLastOrder: Number(daysAgo) || 0,
        avgCycleDays: Number(cycleDays) || 30,
        orderCount: 5,
        unresolvedComplaints: Number(complaints) || 0,
      }),
    [daysAgo, cycleDays, complaints],
  );

  const reorder = useMemo(
    () =>
      computeReorderPlan({
        currentStock: Number(curStock) || 0,
        avgDailyUsage: Number(dailyUse) || 0,
        leadTimeDays: Number(leadDays) || 3,
      }),
    [curStock, dailyUse, leadDays],
  );

  const guard = useMemo(
    () =>
      evaluateOrderRisk({
        wa: gWa,
        price: Number(gPrice) || 0,
        standardPrice: 280000,
        discountPercent: Number(gDisc) || 0,
      }),
    [gWa, gPrice, gDisc],
  );

  const imp = useMemo(
    () => optimizeImposition({ itemWidthCm: Number(impW) || 5, itemHeightCm: Number(impH) || 5, qty: Number(impQty) || 1 }),
    [impW, impH, impQty],
  );

  return (
    <NextAdminShell title="High Engine System">
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
            Pusat Kendali Otomasi &amp; Analitik
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">in.torma High Engine System</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Ringkasan KPI eksekutif, deteksi bottleneck multi-mesin, prediksi churn, ROP stok, anomaly guard, &amp; optimizer imposisi.
          </p>
        </div>

        {/* Executive KPI Strip */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Omzet Periode Ini', value: kpi.revenueCompact, sub: `${kpi.revenueDelta} vs lalu` },
            { label: 'Rata-rata Order (AOV)', value: rupiah(kpi.aov), sub: '142 order aktif/selesai' },
            { label: 'SLA Tepat Waktu', value: `${kpi.onTimeRatePercent}%`, sub: '133 / 142 order on-time' },
            { label: 'Gross Margin', value: `${kpi.grossMarginPercent}%`, sub: 'Target studio ≥40%' },
          ].map((c) => (
            <div key={c.label} className="card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{c.label}</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">{c.value}</p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{c.sub}</p>
            </div>
          ))}
        </section>

        {/* 1. Production Scheduler */}
        <section className="card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">1. Scheduler Beban Mesin &amp; Deteksi Bottleneck</h2>
              <p className="text-xs text-[var(--text-muted)]">Rata-rata utilisasi studio: <strong className="font-mono">{sched.avgUtilizationPercent}%</strong></p>
            </div>
            {sched.bottleneck ? (
              <span className="rounded-full bg-[var(--danger)]/15 px-3 py-1 font-mono text-xs font-semibold text-[var(--danger-fg)]">
                BOTTLENECK: {sched.bottleneck.label}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--success)]/15 px-3 py-1 font-mono text-xs font-semibold text-[var(--success-fg)]">
                SEMUA STASIUN LANCAR
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-[var(--text-muted)]">Antrean Large Format (mnt)<input type="number" min={0} value={lfMin} onChange={(e) => setLfMin(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Antrean Laser A3+ (mnt)<input type="number" min={0} value={a3Min} onChange={(e) => setA3Min(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            <label className="text-xs text-[var(--text-muted)]">Antrean Plotter (mnt)<input type="number" min={0} value={plotMin} onChange={(e) => setPlotMin(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
          </div>
          <div className="space-y-2.5">
            {sched.stations.map((s) => (
              <div key={s.station} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">{s.label}</span>
                  <span className={`font-mono font-semibold ${s.status === 'BOTTLENECK' ? 'text-[var(--danger-fg)]' : s.status === 'PADAT' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>
                    {s.utilizationPercent}% · {s.status} ({s.daysBacklog} hr)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className={`h-full rounded-full ${s.status === 'BOTTLENECK' ? 'bg-[var(--danger)]' : s.status === 'PADAT' ? 'bg-[var(--warning)]' : 'bg-[var(--success)]'}`}
                    style={{ width: `${Math.min(100, s.utilizationPercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 2. Churn Predictor */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Prediksi Churn Pelanggan</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Hari Absen<input type="number" min={0} value={daysAgo} onChange={(e) => setDaysAgo(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Siklus (hr)<input type="number" min={7} value={cycleDays} onChange={(e) => setCycleDays(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Komplain<input type="number" min={0} value={complaints} onChange={(e) => setComplaints(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-1">
              <p className={`font-mono text-sm font-semibold ${churn.band === 'BERISIKO' ? 'text-[var(--danger-fg)]' : churn.band === 'PERHATIAN' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>
                Skor Risiko {churn.riskScore}/100 · {churn.band}
              </p>
              <p className="text-[var(--text-secondary)]">{churn.recommendedAction}</p>
            </div>
          </section>

          {/* 3. Smart Reorder (ROP/EOQ) */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Smart Stock Reorder (ROP)</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Stok Kini<input type="number" min={0} value={curStock} onChange={(e) => setCurStock(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Pakai / Hari<input type="number" min={0} value={dailyUse} onChange={(e) => setDailyUse(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Lead Time<input type="number" min={1} value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-1">
              <p className={reorder.shouldOrderNow ? 'font-mono text-sm font-semibold text-[var(--warning-fg)]' : 'font-mono text-sm font-semibold text-[var(--success-fg)]'}>
                {reorder.shouldOrderNow ? `PESAN SEKARANG: ${reorder.suggestedOrderQty} unit` : 'STOK MASIH AMAN'}
              </p>
              <p className="text-[var(--text-secondary)]">Safety Stock: {reorder.safetyStock} · Titik Reorder (ROP): {reorder.reorderPoint}</p>
            </div>
          </section>

          {/* 4. Order Anomaly Guard */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Order Anomaly &amp; Fraud Guard</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Nomor WA<input value={gWa} onChange={(e) => setGWa(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Harga Input<input type="number" value={gPrice} onChange={(e) => setGPrice(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Diskon (%)<input type="number" value={gDisc} onChange={(e) => setGDisc(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs space-y-1">
              <p className={`font-mono text-sm font-semibold ${guard.level === 'TAHAN' ? 'text-[var(--danger-fg)]' : guard.level === 'TINJAU' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>
                Status Guard: {guard.level}
              </p>
              <p className="text-[var(--text-secondary)]">{guard.flags.length ? guard.flags.join(' · ') : 'Tidak ada anomali terdeteksi.'}</p>
            </div>
          </section>

          {/* 5. Imposition Optimizer */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">5. Multi-Stock Imposition Optimizer</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Lebar (cm)<input type="number" step="0.1" value={impW} onChange={(e) => setImpW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Tinggi (cm)<input type="number" step="0.1" value={impH} onChange={(e) => setImpH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Qty<input type="number" min={1} value={impQty} onChange={(e) => setImpQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="space-y-1.5 text-xs">
              {imp.options.map((opt) => {
                const best = opt.id === imp.recommended.id;
                return (
                  <div key={opt.id} className={`flex items-center justify-between rounded-md border px-3 py-2 ${best ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)] bg-[var(--bg)]'}`}>
                    <span>{opt.label} · {opt.perSheet}/lbr ({opt.sheetsNeeded} lbr · waste {opt.wastePercent}%)</span>
                    <span className="font-mono font-semibold">{rupiah(opt.totalCost)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
