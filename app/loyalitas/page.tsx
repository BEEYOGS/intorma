'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Award } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { evaluateLoyalty } from '../../src/lib/loyalty-points';
import { calculateDpSplit, type DpPercent } from '../../src/lib/dp-split';
import { rupiah } from '../../src/lib/format';

export default function LoyalitasPage() {
  const [totalSpend, setTotalSpend] = useState('1500000');
  const [orderAmount, setOrderAmount] = useState('450000');
  const [dpPercent, setDpPercent] = useState<DpPercent>(50);

  const loyalty = useMemo(() => evaluateLoyalty(Number(totalSpend) || 0), [totalSpend]);
  const dp = useMemo(() => calculateDpSplit(Number(orderAmount) || 0, dpPercent), [orderAmount, dpPercent]);

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Award className="size-3.5" aria-hidden="true" />
            Program loyalitas &amp; pembayaran fleksibel
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Tier Member &amp; Simulasi DP</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Kumpulkan poin dari setiap pesanan cetak di in.torma Singkawang dan atur skema DP sesuai kebutuhan Anda.
          </p>
        </div>

        <div className="card space-y-6 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <label className="w-full max-w-xs text-xs text-[var(--text-muted)]">
              Simulasi Total Belanja Kumulatif (Rp)
              <input
                type="number"
                min={0}
                step={50000}
                value={totalSpend}
                onChange={(e) => setTotalSpend(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <div className="text-left sm:text-right">
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Tier Saat Ini</p>
              <p className="text-3xl font-semibold text-[var(--accent)]">{loyalty.tier}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>Progres menuju {loyalty.nextTier ?? 'Tier Maksimal'}</span>
              <span className="font-mono">{loyalty.progressPercent}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${loyalty.progressPercent}%` }}
              />
            </div>
            {loyalty.nextTier && (
              <p className="text-xs text-[var(--text-muted)]">
                Kurang <strong className="font-mono">{rupiah(loyalty.remainingForNextTier)}</strong> lagi untuk naik ke <strong>{loyalty.nextTier}</strong>.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Estimasi Poin Didapat</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {loyalty.pointsEarned.toLocaleString('id-ID')} poin
              </p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Nilai Tukar Diskon</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--success-fg)] tabular-nums">
                {rupiah(loyalty.redeemableRupiah)}
              </p>
            </div>
          </div>
        </div>

        {/* Simulasi DP */}
        <div className="card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Simulasi Pembayaran DP &amp; Pelunasan</h2>
            <label className="block text-xs text-[var(--text-muted)]">
              Nominal Total Pesanan (Rp)
              <input
                type="number"
                min={0}
                value={orderAmount}
                onChange={(e) => setOrderAmount(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {([30, 50, 70, 100] as DpPercent[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDpPercent(p)}
                  className={`min-h-11 cursor-pointer rounded-md border px-3.5 font-mono text-xs font-medium ${
                    dpPercent === p
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p === 100 ? 'Lunas 100%' : `DP ${p}%`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Bayar Awal (DP {dp.dpPercent}%)</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
                {rupiah(dp.dpAmount)}
              </p>
            </div>
            <div className="border-t border-[var(--border)] pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Sisa pelunasan saat siap ambil</span>
                <span className="font-mono font-semibold tabular-nums">{rupiah(dp.remainingAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/order"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]"
          >
            Mulai Pesan Sekarang
          </Link>
          <Link
            href="/portal"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]"
          >
            Buka Portal Pelanggan
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
