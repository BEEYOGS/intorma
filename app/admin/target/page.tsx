'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { calculateStudioBep } from '../../../src/lib/profit-target';
import { estimateQueueEtaDays } from '../../../src/lib/queue-eta';
import { checkColorContrast } from '../../../src/lib/color-contrast';
import { rupiah } from '../../../src/lib/format';

export default function AdminTargetPage() {
  // BEP
  const [fixedCost, setFixedCost] = useState('12000000');
  const [aov, setAov] = useState('180000');
  const [margin, setMargin] = useState('45');

  // Antrean
  const [activeOrders, setActiveOrders] = useState('10');
  const [dailyCap, setDailyCap] = useState('6');

  // Kontras Warna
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
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Target Omzet (BEP), Antrean &amp; Kontras Warna</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pantau titik impas bulanan studio, beban kapasitas antrean harian, dan keterbacaan warna desain cetak.
          </p>
        </div>

        {/* 1. Target BEP */}
        <section className="card grid gap-6 p-6 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold">1. Titik Impas (BEP) Bulanan</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs text-[var(--text-muted)]">
                Biaya Tetap / Bln (Rp)
                <input type="number" min={0} value={fixedCost} onChange={(e) => setFixedCost(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Rata-rata Order (Rp)
                <input type="number" min={1000} value={aov} onChange={(e) => setAov(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Margin Kotor (%)
                <input type="number" min={5} max={95} value={margin} onChange={(e) => setMargin(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Target Omzet BEP</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(bep.bepRevenueMonthly)}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Order / Bulan</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{bep.bepOrdersMonthly} order</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Laba / Order</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums">{rupiah(bep.profitPerOrder)}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Minimal / Hari</p>
              <p className="mt-1 font-mono text-base font-semibold text-[var(--success-fg)] tabular-nums">{bep.ordersPerDayNeeded} order</p>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 2. Estimator Antrean */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. Beban Antrean Produksi</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Order Aktif Saat Ini
                <input type="number" min={0} value={activeOrders} onChange={(e) => setActiveOrders(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Kapasitas / Hari
                <input type="number" min={1} value={dailyCap} onChange={(e) => setDailyCap(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-center">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Beban</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{eta.loadPercent}%</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Status</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--accent)]">{eta.statusLabel}</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">ETA Baru</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{eta.estimatedDays} hari</p>
              </div>
            </div>
          </section>

          {/* 3. Kontras Warna Desain */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. Cek Kontras Warna Spanduk / Brosur</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Warna Teks
                <input value={fgColor} onChange={(e) => setFgColor(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Warna Latar
                <input value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <div
              className="flex items-center justify-between rounded-lg border border-[var(--border)] px-4 py-5"
              style={{ color: fgColor, backgroundColor: bgColor }}
            >
              <span className="text-base font-semibold">Contoh Teks Spanduk</span>
              <span className="font-mono text-xs font-semibold">
                {contrast.ratio}:1 · {contrast.aaaNormal ? 'AAA' : contrast.aaNormal ? 'AA' : contrast.aaLarge ? 'AA Besar' : 'Kurang'}
              </span>
            </div>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
