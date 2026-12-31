'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { calculateStudioBep } from '../../../src/lib/profit-target';
import { estimateQueueEtaDays } from '../../../src/lib/queue-eta';
import { checkColorContrast } from '../../../src/lib/color-contrast';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminTargetPage() {
  const [fixedCost, setFixedCost] = useState('12000000');
  const [aov, setAov] = useState('180000');
  const [margin, setMargin] = useState('45');

  const [activeOrders, setActiveOrders] = useState('10');
  const [dailyCap, setDailyCap] = useState('6');

  const [fgColor, setFgColor] = useState('#ffffff');
  const [bgColor, setBgColor] = useState('#111827');

  const bep = useMemo(
    () =>
      calculateStudioBep({
        monthlyFixedCost: Number(fixedCost) || 0,
        avgOrderValue: Number(aov) || 1000,
        grossMarginPercent: Number(margin) || 35,
      }),
    [fixedCost, aov, margin],
  );

  const eta = useMemo(
    () =>
      estimateQueueEtaDays({
        activeOrders: Number(activeOrders) || 0,
        dailyCapacity: Number(dailyCap) || 6,
      }),
    [activeOrders, dailyCap],
  );

  const contrast = useMemo(() => checkColorContrast(fgColor, bgColor), [fgColor, bgColor]);

  return (
    <NextAdminShell title="Target BEP & Alat Studio">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Target Omzet (BEP), Antrean &amp; Kontras Warna
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Pantau titik impas bulanan studio, beban kapasitas antrean harian, dan keterbacaan warna desain cetak.
          </p>
        </div>

        <section className="oc-card grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Titik Impas (BEP) Bulanan
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Biaya Tetap / Bln (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(fixedCost)}
                  onChange={(e) => setFixedCost(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Rata-rata Order (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(aov)}
                  onChange={(e) => setAov(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Margin Kotor (%)
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={margin}
                  onChange={(e) => setMargin(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Target Omzet BEP
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(bep.bepRevenueMonthly)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Order / Bulan
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {bep.bepOrdersMonthly} order
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Laba / Order
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(bep.profitPerOrder)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Minimal / Hari
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {bep.ordersPerDayNeeded} order
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Beban Antrean Produksi
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Order Aktif Saat Ini
                <input
                  type="number"
                  min={0}
                  value={activeOrders}
                  onChange={(e) => setActiveOrders(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Kapasitas / Hari
                <input
                  type="number"
                  min={1}
                  value={dailyCap}
                  onChange={(e) => setDailyCap(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Beban</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {eta.loadPercent}%
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  Status
                </p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--v2-text-accent)]">
                  {eta.statusLabel}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">
                  ETA Baru
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {eta.estimatedDays} hari
                </p>
              </div>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. Cek Kontras Warna Spanduk / Brosur
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Warna Teks
                <input
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Warna Latar
                <input
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm"
                />
              </label>
            </div>
            <div
              className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] px-4 py-5"
              style={{ color: fgColor, backgroundColor: bgColor }}
            >
              <span className="text-base font-semibold">Contoh Teks Spanduk</span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {contrast.ratio}:1 ·{' '}
                {contrast.aaaNormal
                  ? 'AAA'
                  : contrast.aaNormal
                    ? 'AA'
                    : contrast.aaLarge
                      ? 'AA Besar'
                      : 'Kurang'}
              </span>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
