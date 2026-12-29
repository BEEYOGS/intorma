'use client';

import { useMemo, useState } from 'react';
import { Sparkles } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { computeSeasonalCashback, SEASONAL_PROMOS } from '../../src/lib/cashback-promo';
import { buildWaShareUrl } from '../../src/lib/whatsapp-share';
import { rupiah } from '../../src/lib/format';

export default function PromoMusimanPage() {
  const [estimateOrder, setEstimateOrder] = useState('500000');
  const cleanAmount = useMemo(() => Number(estimateOrder) || 0, [estimateOrder]);

  return (
    <NextShell>
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Kalender promo tahunan Singkawang
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Promo Musiman &amp; Cashback Event</h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            Simulasikan cashback otomatis untuk momen besar seperti Cap Go Meh, Ramadan, 17 Agustus, dan cetak kalender akhir tahun.
          </p>
        </div>

        <label className="block max-w-xs text-xs text-[var(--text-muted)]">
          Simulasi Nilai Pesanan Anda (Rp)
          <input
            type="number"
            min={0}
            step={50000}
            value={estimateOrder}
            onChange={(e) => setEstimateOrder(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
          />
        </label>

        <div className="grid gap-6 md:grid-cols-2">
          {SEASONAL_PROMOS.map((promo) => {
            const cb = computeSeasonalCashback(cleanAmount, promo);
            const waUrl = buildWaShareUrl('6289617607952', `Halo in.torma! Saya ingin tanya ${promo.title} untuk estimasi order ${rupiah(cleanAmount)}.`);
            return (
              <article key={promo.id} className="card flex flex-col justify-between gap-5 p-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{promo.period}</span>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-on-soft)]">
                      Cashback {promo.cashbackPercent}%
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold">{promo.title}</h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{promo.note}</p>
                  <p className="pt-2 text-xs text-[var(--text-muted)]">
                    Min. order {rupiah(promo.minOrder)} · Maks cashback {rupiah(promo.maxCashback)}
                  </p>
                  <p className={`font-mono text-lg font-semibold tabular-nums ${cb > 0 ? 'text-[var(--success-fg)]' : 'text-[var(--text-muted)]'}`}>
                    {cb > 0 ? `Potensi Cashback: ${rupiah(cb)}` : 'Belum mencapai minimal order'}
                  </p>
                </div>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Klaim via WhatsApp
                </a>
              </article>
            );
          })}
        </div>
      </section>
    </NextShell>
  );
}
