'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { scheduleProductionLoad } from '../../../src/lib/production-scheduler';
import { predictCustomerChurn } from '../../../src/lib/churn-predictor';
import { computeReorderPlan } from '../../../src/lib/reorder-engine';
import { evaluateOrderRisk } from '../../../src/lib/order-guard';
import { buildExecutiveKpiSnapshot } from '../../../src/lib/kpi-snapshot';
import { optimizeImposition } from '../../../src/lib/imposition-optimizer';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminHighEnginePage() {
  const [lfMin, setLfMin] = useState('620');
  const [a3Min, setA3Min] = useState('340');
  const [plotMin, setPlotMin] = useState('210');

  const [daysAgo, setDaysAgo] = useState('78');
  const [cycleDays, setCycleDays] = useState('30');
  const [complaints, setComplaints] = useState('0');

  const [curStock, setCurStock] = useState('12');
  const [dailyUse, setDailyUse] = useState('3');
  const [leadDays, setLeadDays] = useState('4');

  const [gWa, setGWa] = useState('081200000000');
  const [gPrice, setGPrice] = useState('250000');
  const [gDisc, setGDisc] = useState('10');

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
    () =>
      optimizeImposition({
        itemWidthCm: Number(impW) || 5,
        itemHeightCm: Number(impH) || 5,
        qty: Number(impQty) || 1,
      }),
    [impW, impH, impQty],
  );

  return (
    <NextAdminShell title="High Engine System">
      <div className="space-y-5">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            Pusat Kendali Otomasi &amp; Analitik (Simulasi)
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            in.torma High Engine System
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Simulasi KPI eksekutif, deteksi bottleneck multi-mesin, prediksi churn, ROP stok, anomaly guard, &amp; optimizer imposisi.
          </p>
        </div>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Omzet Simulasi',
              value: kpi.revenueCompact,
              sub: `${kpi.revenueDelta} vs lalu`,
            },
            {
              label: 'Rata-rata Order (AOV)',
              value: rupiah(kpi.aov),
              sub: '142 order simulasi',
            },
            {
              label: 'SLA Tepat Waktu',
              value: `${kpi.onTimeRatePercent}%`,
              sub: '133 / 142 order on-time',
            },
            {
              label: 'Gross Margin',
              value: `${kpi.grossMarginPercent}%`,
              sub: 'Target studio ≥40%',
            },
          ].map((c) => (
            <div key={c.label} className="oc-card p-4">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                {c.label}
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {c.value}
              </p>
              <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">{c.sub}</p>
            </div>
          ))}
        </section>

        <section className="oc-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                1. Scheduler Beban Mesin &amp; Deteksi Bottleneck
              </h2>
              <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                Rata-rata utilisasi studio:{' '}
                <strong className="font-mono text-[var(--v2-text-base)]">
                  {sched.avgUtilizationPercent}%
                </strong>
              </p>
            </div>
            {sched.bottleneck ? (
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--v2-danger-fg)]">
                BOTTLENECK: {sched.bottleneck.label}
              </span>
            ) : (
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--v2-success-fg)]">
                SEMUA STASIUN LANCAR
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Antrean Large Format (mnt)
              <input
                type="number"
                min={0}
                value={lfMin}
                onChange={(e) => setLfMin(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Antrean Laser A3+ (mnt)
              <input
                type="number"
                min={0}
                value={a3Min}
                onChange={(e) => setA3Min(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Antrean Plotter (mnt)
              <input
                type="number"
                min={0}
                value={plotMin}
                onChange={(e) => setPlotMin(e.target.value)}
                className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
              />
            </label>
          </div>
          <div className="space-y-2.5">
            {sched.stations.map((s) => (
              <div key={s.station} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[var(--v2-text-base)]">{s.label}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      s.status === 'BOTTLENECK'
                        ? 'text-[var(--v2-danger-fg)]'
                        : s.status === 'PADAT'
                          ? 'text-[var(--v2-warning-fg)]'
                          : 'text-[var(--v2-success-fg)]'
                    }`}
                  >
                    {s.utilizationPercent}% · {s.status} ({s.daysBacklog} hr)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-02)]">
                  <div
                    className={`h-full rounded-[2px] ${
                      s.status === 'BOTTLENECK'
                        ? 'bg-[var(--v2-danger-fg)]'
                        : s.status === 'PADAT'
                          ? 'bg-[var(--v2-warning-fg)]'
                          : 'bg-[var(--v2-success-fg)]'
                    }`}
                    style={{ width: `${Math.min(100, s.utilizationPercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Prediksi Churn Pelanggan
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Hari Absen
                <input
                  type="number"
                  min={0}
                  value={daysAgo}
                  onChange={(e) => setDaysAgo(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Siklus (hr)
                <input
                  type="number"
                  min={7}
                  value={cycleDays}
                  onChange={(e) => setCycleDays(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Komplain
                <input
                  type="number"
                  min={0}
                  value={complaints}
                  onChange={(e) => setComplaints(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <p
                className={`font-mono text-sm font-semibold tabular-nums ${
                  churn.band === 'BERISIKO'
                    ? 'text-[var(--v2-danger-fg)]'
                    : churn.band === 'PERHATIAN'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-success-fg)]'
                }`}
              >
                Skor Risiko {churn.riskScore}/100 · {churn.band}
              </p>
              <p className="text-[var(--v2-text-muted)]">{churn.recommendedAction}</p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Smart Stock Reorder (ROP)
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Stok Kini
                <input
                  type="number"
                  min={0}
                  value={curStock}
                  onChange={(e) => setCurStock(e.target.value)}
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
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lead Time
                <input
                  type="number"
                  min={1}
                  value={leadDays}
                  onChange={(e) => setLeadDays(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <p
                className={`font-mono text-sm font-semibold tabular-nums ${
                  reorder.shouldOrderNow
                    ? 'text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-success-fg)]'
                }`}
              >
                {reorder.shouldOrderNow
                  ? `PESAN SEKARANG: ${reorder.suggestedOrderQty} unit`
                  : 'STOK MASIH AMAN'}
              </p>
              <p className="tabular-nums text-[var(--v2-text-muted)]">
                Safety Stock: {reorder.safetyStock} · Titik Reorder (ROP): {reorder.reorderPoint}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Order Anomaly &amp; Fraud Guard
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Nomor WA
                <input
                  value={gWa}
                  onChange={(e) => setGWa(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga Input (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(gPrice)}
                  onChange={(e) => setGPrice(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Diskon (%)
                <input
                  type="number"
                  value={gDisc}
                  onChange={(e) => setGDisc(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <p
                className={`font-mono text-sm font-semibold ${
                  guard.level === 'TAHAN'
                    ? 'text-[var(--v2-danger-fg)]'
                    : guard.level === 'TINJAU'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-success-fg)]'
                }`}
              >
                Status Guard: {guard.level}
              </p>
              <p className="text-[var(--v2-text-muted)]">
                {guard.flags.length ? guard.flags.join(' · ') : 'Tidak ada anomali terdeteksi.'}
              </p>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Multi-Stock Imposition Optimizer
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Lebar (cm)
                <input
                  type="number"
                  step="0.1"
                  value={impW}
                  onChange={(e) => setImpW(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tinggi (cm)
                <input
                  type="number"
                  step="0.1"
                  value={impH}
                  onChange={(e) => setImpH(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Qty
                <input
                  type="number"
                  min={1}
                  value={impQty}
                  onChange={(e) => setImpQty(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="space-y-1.5 text-xs">
              {imp.options.map((opt) => {
                const best = opt.id === imp.recommended.id;
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center justify-between rounded-[4px] border-[0.5px] px-3 py-2 ${
                      best
                        ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-base)]'
                        : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                    }`}
                  >
                    <span className="tabular-nums">
                      {opt.label} · {opt.perSheet}/lbr ({opt.sheetsNeeded} lbr · waste {opt.wastePercent}%)
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {rupiah(opt.totalCost)}
                    </span>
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
