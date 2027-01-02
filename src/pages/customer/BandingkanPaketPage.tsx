import { useMemo, useState } from 'react';
import { Check, Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { buildThreeTierQuote } from '../../lib/quote-comparison';
import { buildWaShareUrl } from '../../lib/whatsapp-share';
import { STUDIO_DEFAULT_WA } from '../../lib/gowa-config';
import { rupiah } from '../../lib/format';

export function BandingkanPaketPage() {
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [qty, setQty] = useState('2');

  const areaM2 = useMemo(
    () => Number((((Number(widthCm) || 50) / 100) * ((Number(heightCm) || 50) / 100)).toFixed(2)),
    [widthCm, heightCm],
  );
  const options = useMemo(() => buildThreeTierQuote(areaM2, Number(qty) || 1), [areaM2, qty]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Pilih kualitas paling pas
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">Bandingkan 3 Pilihan Cetak</h1>
          <p className="max-w-2xl text-sm text-[var(--v2-text-muted)]">
            Masukkan ukuran &amp; jumlah untuk langsung membandingkan opsi Ekonomis, Standar, dan Premium secara transparan.
          </p>
        </div>

        <div className="oc-card grid gap-4 p-6 sm:grid-cols-3">
          <label className="text-xs text-[var(--v2-text-faint)]">Lebar (cm)<input type="number" min={10} value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
          <label className="text-xs text-[var(--v2-text-faint)]">Tinggi (cm)<input type="number" min={10} value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
          <label className="text-xs text-[var(--v2-text-faint)]">Jumlah (pcs)<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" /></label>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {options.map((opt) => {
            const waUrl = buildWaShareUrl(
              STUDIO_DEFAULT_WA,
              `Halo in.torma! Saya pilih paket *${opt.tier}* (${opt.media})\nUkuran: ${widthCm}×${heightCm} cm × ${qty} pcs\nEstimasi: ${rupiah(opt.price)}`,
            );
            return (
              <article
                key={opt.tier}
                className={`oc-card flex flex-col justify-between gap-6 p-6 ${opt.highlight ? 'border-[var(--v2-info-border)] ring-1 ring-[var(--v2-bg-accent)]' : ''}`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{opt.tier}</h2>
                    {opt.highlight && (
                      <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-info-fg)]">
                        Rekomendasi
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--v2-text-faint)]">{opt.media} · {opt.etaLabel}</p>
                  <p className="font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(opt.price)}</p>
                  <ul className="space-y-2 border-t border-[var(--v2-border-muted)] pt-4 text-xs text-[var(--v2-text-muted)]">
                    {opt.perks.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-text-accent)]" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-[4px] px-4 text-sm font-semibold ${opt.highlight ? 'oc-btn-contrast' : 'oc-btn-neutral'}`}
                >
                  Pilih {opt.tier} via WA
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
