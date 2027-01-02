import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Award } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { evaluateLoyalty } from '../../lib/loyalty-points';
import { calculateDpSplit, type DpPercent } from '../../lib/dp-split';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function LoyalitasPage() {
  const [totalSpend, setTotalSpend] = useState('1500000');
  const [orderAmount, setOrderAmount] = useState('450000');
  const [dpPercent, setDpPercent] = useState<DpPercent>(50);

  const loyalty = useMemo(() => evaluateLoyalty(Number.parseInt(digitsOnly(totalSpend), 10) || 0), [totalSpend]);
  const dp = useMemo(() => calculateDpSplit(Number.parseInt(digitsOnly(orderAmount), 10) || 0, dpPercent), [orderAmount, dpPercent]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Award className="size-3.5" aria-hidden="true" />
            Program loyalitas &amp; pembayaran fleksibel
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Tier Member &amp; Simulasi DP</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Kumpulkan poin dari setiap pesanan cetak di in.torma Singkawang dan atur skema DP sesuai kebutuhan Anda.
          </p>
        </div>

        <div className="oc-card space-y-6 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <label className="w-full max-w-xs text-xs text-[var(--v2-text-faint)]">
              Simulasi Total Belanja Kumulatif (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(totalSpend)}
                onChange={(e) => setTotalSpend(digitsOnly(e.target.value))}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
            <div className="text-left sm:text-right">
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Tier Saat Ini</p>
              <p className="text-3xl font-semibold text-[var(--v2-text-accent)]">{loyalty.tier}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[var(--v2-text-muted)]">
              <span>Progres menuju {loyalty.nextTier ?? 'Tier Maksimal'}</span>
              <span className="font-mono tabular-nums">{loyalty.progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-02)]">
              <div
                className="h-full rounded-[2px] bg-[var(--v2-bg-accent)] transition-all"
                style={{ width: `${loyalty.progressPercent}%` }}
              />
            </div>
            {loyalty.nextTier && (
              <p className="text-xs text-[var(--v2-text-faint)]">
                Kurang <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(loyalty.remainingForNextTier)}</strong> lagi untuk naik ke <strong>{loyalty.nextTier}</strong>.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Estimasi Poin Didapat</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {loyalty.pointsEarned.toLocaleString('id-ID')} poin
              </p>
            </div>
            <div className="rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Nilai Tukar Diskon</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {rupiah(loyalty.redeemableRupiah)}
              </p>
            </div>
          </div>
        </div>

        {/* Simulasi DP */}
        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Simulasi Pembayaran DP &amp; Pelunasan</h2>
            <label className="block text-xs text-[var(--v2-text-faint)]">
              Nominal Total Pesanan (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(orderAmount)}
                onChange={(e) => setOrderAmount(digitsOnly(e.target.value))}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {([30, 50, 70, 100] as DpPercent[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDpPercent(p)}
                  className={`min-h-11 cursor-pointer rounded-[4px] border px-3.5 font-mono text-xs font-medium ${
                    dpPercent === p
                      ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                  }`}
                >
                  {p === 100 ? 'Lunas 100%' : `DP ${p}%`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-center gap-3 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Bayar Awal (DP {dp.dpPercent}%)</p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(dp.dpAmount)}
              </p>
            </div>
            <div className="border-t border-[var(--v2-border-muted)] pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)]">Sisa pelunasan saat siap ambil</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(dp.remainingAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/order"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Mulai Pesan Sekarang
          </AppLink>
          <AppLink
            href="/portal"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Buka Portal Pelanggan
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
