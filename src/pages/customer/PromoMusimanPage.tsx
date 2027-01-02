import { useMemo, useState } from 'react';
import { Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { computeSeasonalCashback, SEASONAL_PROMOS } from '../../lib/cashback-promo';
import { buildWaShareUrl } from '../../lib/whatsapp-share';
import { STUDIO_DEFAULT_WA } from '../../lib/gowa-config';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function PromoMusimanPage() {
  const [estimateOrder, setEstimateOrder] = useState('500000');
  const cleanAmount = useMemo(() => Number.parseInt(digitsOnly(estimateOrder), 10) || 0, [estimateOrder]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Kalender promo tahunan Singkawang
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">Promo Musiman &amp; Cashback Event</h1>
          <p className="max-w-2xl text-sm text-[var(--v2-text-muted)]">
            Simulasikan cashback otomatis untuk momen besar seperti Cap Go Meh, Ramadan, 17 Agustus, dan cetak kalender akhir tahun.
          </p>
        </div>

        <label className="block max-w-xs text-xs text-[var(--v2-text-faint)]">
          Simulasi Nilai Pesanan Anda (Rp)
          <input
            type="text"
            inputMode="numeric"
            value={formatIdInput(estimateOrder)}
            onChange={(e) => setEstimateOrder(digitsOnly(e.target.value))}
            className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
          />
        </label>

        <div className="grid gap-6 md:grid-cols-2">
          {SEASONAL_PROMOS.map((promo) => {
            const cb = computeSeasonalCashback(cleanAmount, promo);
            const waUrl = buildWaShareUrl(STUDIO_DEFAULT_WA, `Halo in.torma! Saya ingin tanya ${promo.title} untuk estimasi order ${rupiah(cleanAmount)}.`);
            return (
              <article key={promo.id} className="oc-card flex flex-col justify-between gap-5 p-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">{promo.period}</span>
                    <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--v2-info-fg)]">
                      Cashback {promo.cashbackPercent}%
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{promo.title}</h2>
                  <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{promo.note}</p>
                  <p className="pt-2 text-xs tabular-nums text-[var(--v2-text-faint)]">
                    Min. order {rupiah(promo.minOrder)} · Maks cashback {rupiah(promo.maxCashback)}
                  </p>
                  <p className={`font-mono text-lg font-semibold tabular-nums ${cb > 0 ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-text-faint)]'}`}>
                    {cb > 0 ? `Potensi Cashback: ${rupiah(cb)}` : 'Belum mencapai minimal order'}
                  </p>
                </div>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="oc-btn-contrast inline-flex min-h-11 items-center justify-center rounded-[4px] px-4 text-sm font-semibold"
                >
                  Klaim via WhatsApp
                </a>
              </article>
            );
          })}
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
