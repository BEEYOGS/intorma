'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Zap } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { calculateRushSurcharge, PRIORITY_OPTIONS, type PriorityTier } from '../../src/lib/rush-surcharge';
import { calculateStickerSheet } from '../../src/lib/sticker-sheet';
import { rupiah } from '../../src/lib/format';

export default function EstimasiKilatPage() {
  const [baseSubtotal, setBaseSubtotal] = useState('150000');
  const [tier, setTier] = useState<PriorityTier>('ekspres_24h');

  const [stW, setStW] = useState('5');
  const [stH, setStH] = useState('5');
  const [stQty, setStQty] = useState('100');

  const rush = useMemo(
    () => calculateRushSurcharge(Number(baseSubtotal) || 0, tier),
    [baseSubtotal, tier],
  );

  const sticker = useMemo(
    () =>
      calculateStickerSheet({
        itemWidthCm: Number(stW) || 5,
        itemHeightCm: Number(stH) || 5,
        qty: Number(stQty) || 1,
      }),
    [stW, stH, stQty],
  );

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Zap className="size-3.5" aria-hidden="true" />
            Layanan prioritas &amp; estimasi cepat
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Estimasi Kilat &amp; Lembar Stiker A3+</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Simulasikan tambahan biaya ekspres / same-day serta jumlah lembar stiker A3+ sebelum membuat pesanan.
          </p>
        </div>

        {/* Simulasi Prioritas */}
        <div className="card space-y-5 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <label className="w-full max-w-xs text-xs text-[var(--text-muted)]">
              Subtotal Pesanan Dasar (Rp)
              <input
                type="number"
                min={0}
                value={baseSubtotal}
                onChange={(e) => setBaseSubtotal(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <div className="text-left sm:text-right">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                Total dengan {rush.tier.label}
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
                {rupiah(rush.totalWithRush)}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Biaya prioritas: <strong className="font-mono">{rupiah(rush.surcharge)}</strong>
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {PRIORITY_OPTIONS.map((opt) => {
              const active = opt.id === tier;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTier(opt.id)}
                  className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{opt.label}</span>
                    <span className="font-mono text-xs text-[var(--accent)]">
                      {opt.surchargePercent === 0 ? 'Gratis' : `+${opt.surchargePercent}%`}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{opt.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulasi Stiker A3+ */}
        <div className="card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Cek Jumlah Lembar Stiker A3+</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">
                Lebar (cm)
                <input type="number" min={1} value={stW} onChange={(e) => setStW(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Tinggi (cm)
                <input type="number" min={1} value={stH} onChange={(e) => setStH(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-muted)]">
                Qty (pcs)
                <input type="number" min={1} value={stQty} onChange={(e) => setStQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
              </label>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Area cetak efektif 31 × 47 cm dengan jarak potong otomatis 0,3 cm.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Muat per Lembar</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{sticker.perSheet} pcs</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Lembar Dibutuhkan</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                  {sticker.sheetsNeeded} lbr
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
              <span className="text-xs text-[var(--text-secondary)]">Estimasi cetak</span>
              <span className="font-mono text-lg font-semibold tabular-nums">{rupiah(sticker.estimatedCost)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/order"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
          >
            Lanjut Buat Pesanan
          </Link>
          <Link
            href="/jam-buka"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]"
          >
            Cek Jam Buka Studio
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
