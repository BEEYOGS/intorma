'use client';

import { useMemo, useState } from 'react';
import { Check, Sparkles } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { buildThreeTierQuote } from '../../src/lib/quote-comparison';
import { buildWaShareUrl } from '../../src/lib/whatsapp-share';
import { rupiah } from '../../src/lib/format';

export default function BandingkanPaketPage() {
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [qty, setQty] = useState('2');

  const areaM2 = useMemo(
    () => Number((((Number(widthCm) || 50) / 100) * ((Number(heightCm) || 50) / 100)).toFixed(2)),
    [widthCm, heightCm],
  );
  const options = useMemo(() => buildThreeTierQuote(areaM2, Number(qty) || 1), [areaM2, qty]);

  return (
    <NextShell>
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Pilih kualitas paling pas
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Bandingkan 3 Pilihan Cetak</h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            Masukkan ukuran &amp; jumlah untuk langsung membandingkan opsi Ekonomis, Standar, dan Premium secara transparan.
          </p>
        </div>

        <div className="card grid gap-4 p-6 sm:grid-cols-3">
          <label className="text-xs text-[var(--text-muted)]">Lebar (cm)<input type="number" min={10} value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
          <label className="text-xs text-[var(--text-muted)]">Tinggi (cm)<input type="number" min={10} value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
          <label className="text-xs text-[var(--text-muted)]">Jumlah (pcs)<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {options.map((opt) => {
            const waUrl = buildWaShareUrl(
              '6289617607952',
              `Halo in.torma! Saya pilih paket *${opt.tier}* (${opt.media})\nUkuran: ${widthCm}×${heightCm} cm × ${qty} pcs\nEstimasi: ${rupiah(opt.price)}`,
            );
            return (
              <article
                key={opt.tier}
                className={`card flex flex-col justify-between gap-6 p-6 ${opt.highlight ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : ''}`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{opt.tier}</h2>
                    {opt.highlight && (
                      <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--on-accent)]">
                        Rekomendasi
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{opt.media} · {opt.etaLabel}</p>
                  <p className="font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">{rupiah(opt.price)}</p>
                  <ul className="space-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
                    {opt.perks.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-sm font-semibold ${opt.highlight ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border border-[var(--border)] hover:bg-[var(--surface-hover)]'}`}
                >
                  Pilih {opt.tier} via WA
                </a>
              </article>
            );
          })}
        </div>
      </section>
    </NextShell>
  );
}
