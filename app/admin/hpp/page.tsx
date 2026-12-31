'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { estimateHppMargin } from '../../../src/lib/margin-estimator';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminHppPage() {
  const [material, setMaterial] = useState('15000');
  const [ink, setInk] = useState('5000');
  const [labor, setLabor] = useState('4000');
  const [overhead, setOverhead] = useState('25000');
  const [qty, setQty] = useState('10');
  const [margin, setMargin] = useState('45');

  const res = useMemo(
    () =>
      estimateHppMargin({
        materialCostPerUnit: Number(material) || 0,
        inkAndFinishingPerUnit: Number(ink) || 0,
        laborPerUnit: Number(labor) || 0,
        overheadTotal: Number(overhead) || 0,
        qty: Number(qty) || 1,
        targetMarginPercent: Number(margin) || 0,
      }),
    [material, ink, labor, overhead, qty, margin],
  );

  return (
    <NextAdminShell title="Kalkulator HPP">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Kalkulator HPP &amp; Margin Laba
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Hitung harga pokok produksi per unit, saran harga jual, dan proyeksi laba kotor studio.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="oc-card grid gap-4 p-5 sm:grid-cols-2">
          <label className="text-xs text-[var(--v2-text-muted)]">
            Biaya Bahan / Unit (Rp)
            <input
              type="text"
              inputMode="numeric"
              value={formatIdInput(material)}
              onChange={(e) => setMaterial(digitsOnly(e.target.value))}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Tinta &amp; Finishing / Unit (Rp)
            <input
              type="text"
              inputMode="numeric"
              value={formatIdInput(ink)}
              onChange={(e) => setInk(digitsOnly(e.target.value))}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Tenaga Kerja / Unit (Rp)
            <input
              type="text"
              inputMode="numeric"
              value={formatIdInput(labor)}
              onChange={(e) => setLabor(digitsOnly(e.target.value))}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Overhead Tetap / Batch (Rp)
            <input
              type="text"
              inputMode="numeric"
              value={formatIdInput(overhead)}
              onChange={(e) => setOverhead(digitsOnly(e.target.value))}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Jumlah Produksi (Qty)
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-[var(--v2-text-muted)]">
            Target Margin (%)
            <input
              type="number"
              min={0}
              max={90}
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
              className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
            />
          </label>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              HPP per Unit
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {rupiah(res.unitHpp)}
            </p>
          </div>
          <div className="oc-card p-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Total HPP Batch
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {rupiah(res.totalHpp)}
            </p>
          </div>
          <div className="oc-card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Saran Harga Jual
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
              {rupiah(res.suggestedUnitPrice)}{' '}
              <span className="text-xs font-normal text-[var(--v2-text-faint)]">/ unit</span>
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
              Total omzet batch: {rupiah(res.suggestedTotalPrice)}
            </p>
          </div>
          <div className="oc-card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              Proyeksi Laba Kotor
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
              {rupiah(res.totalProfit)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-[var(--v2-text-muted)]">
              {rupiah(res.unitProfit)} / unit · Margin efektif {res.effectiveMarginPercent}%
            </p>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
