import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Zap } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { calculateRushSurcharge, PRIORITY_OPTIONS, type PriorityTier } from '../../lib/rush-surcharge';
import { calculateStickerSheet } from '../../lib/sticker-sheet';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function EstimasiKilatPage() {
  const [baseSubtotal, setBaseSubtotal] = useState('150000');
  const [tier, setTier] = useState<PriorityTier>('ekspres_24h');

  const [stW, setStW] = useState('5');
  const [stH, setStH] = useState('5');
  const [stQty, setStQty] = useState('100');

  const rush = useMemo(
    () => calculateRushSurcharge(Number.parseInt(digitsOnly(baseSubtotal), 10) || 0, tier),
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
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Zap className="size-3.5" aria-hidden="true" />
            Layanan prioritas &amp; estimasi cepat
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Estimasi Kilat &amp; Lembar Stiker A3+</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Simulasikan tambahan biaya ekspres / same-day serta jumlah lembar stiker A3+ sebelum membuat pesanan.
          </p>
        </div>

        {/* Simulasi Prioritas */}
        <div className="oc-card space-y-5 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <label className="w-full max-w-xs text-xs text-[var(--v2-text-faint)]">
              Subtotal Pesanan Dasar (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(baseSubtotal)}
                onChange={(e) => setBaseSubtotal(digitsOnly(e.target.value))}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
            <div className="text-left sm:text-right">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                Total dengan {rush.tier.label}
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(rush.totalWithRush)}
              </p>
              <p className="text-xs text-[var(--v2-text-faint)]">
                Biaya prioritas: <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(rush.surcharge)}</strong>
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
                  className={`flex cursor-pointer flex-col gap-1 rounded-[6px] border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] hover:border-[var(--v2-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--v2-text-base)]">{opt.label}</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--v2-text-accent)]">
                      {opt.surchargePercent === 0 ? 'Gratis' : `+${opt.surchargePercent}%`}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--v2-text-muted)]">{opt.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulasi Stiker A3+ */}
        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Cek Jumlah Lembar Stiker A3+</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Lebar (cm)
                <input type="number" min={1} value={stW} onChange={(e) => setStW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Tinggi (cm)
                <input type="number" min={1} value={stH} onChange={(e) => setStH(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Qty (pcs)
                <input type="number" min={1} value={stQty} onChange={(e) => setStQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <p className="text-xs text-[var(--v2-text-faint)]">
              Area cetak efektif 31 × 47 cm dengan jarak potong otomatis 0,3 cm.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Muat per Lembar</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">{sticker.perSheet} pcs</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Lembar Dibutuhkan</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                  {sticker.sheetsNeeded} lbr
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--v2-border-muted)] pt-3">
              <span className="text-xs text-[var(--v2-text-muted)]">Estimasi cetak</span>
              <span className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(sticker.estimatedCost)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/order"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Lanjut Buat Pesanan
          </AppLink>
          <AppLink
            href="/jam-buka"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Cek Jam Buka Studio
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
