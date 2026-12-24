'use client';

import { useMemo, useState } from 'react';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { estimateHppMargin } from '../../../src/lib/margin-estimator';
import { rupiah } from '../../../src/lib/format';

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
        <h1 className="text-2xl font-semibold tracking-tight">Kalkulator HPP &amp; Margin Laba</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Hitung harga pokok produksi per unit, saran harga jual, dan proyeksi laba kotor studio.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <label className="text-xs text-[var(--text-muted)]">
            Biaya Bahan / Unit (Rp)
            <input type="number" min={0} value={material} onChange={(e) => setMaterial(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            Tinta &amp; Finishing / Unit (Rp)
            <input type="number" min={0} value={ink} onChange={(e) => setInk(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            Tenaga Kerja / Unit (Rp)
            <input type="number" min={0} value={labor} onChange={(e) => setLabor(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            Overhead Tetap / Batch (Rp)
            <input type="number" min={0} value={overhead} onChange={(e) => setOverhead(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            Jumlah Produksi (Qty)
            <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            Target Margin (%)
            <input type="number" min={0} max={90} value={margin} onChange={(e) => setMargin(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
          </label>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">HPP per Unit</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{rupiah(res.unitHpp)}</p>
          </div>
          <div className="card p-4">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Total HPP Batch</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{rupiah(res.totalHpp)}</p>
          </div>
          <div className="card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Saran Harga Jual</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent)]">
              {rupiah(res.suggestedUnitPrice)} <span className="text-xs font-normal text-[var(--text-muted)]">/ unit</span>
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
              Total omzet batch: {rupiah(res.suggestedTotalPrice)}
            </p>
          </div>
          <div className="card p-4 sm:col-span-2">
            <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Proyeksi Laba Kotor</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--success-fg)]">
              {rupiah(res.totalProfit)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {rupiah(res.unitProfit)} / unit · Margin efektif {res.effectiveMarginPercent}%
            </p>
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
