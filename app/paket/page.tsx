import Link from 'next/link';
import { ArrowRight, ChevronRight, Sparkles } from '../../src/components/ui/d2-icons-client';
import { NextShell } from '../_components/NextShell';
import { bundleSavings, PROMO_BUNDLES } from '../../src/lib/promo-bundle';
import { resolveBundleThemeKey } from '../../src/lib/bundling-engine';
import { PRINT_MEDIA_SPECS } from '../../src/lib/price-compare';
import { rupiah } from '../../src/lib/format';

export const metadata = {
  title: 'Paket Bundling UMKM & Perbandingan Bahan — in.torma',
  description: 'Paket cetak hemat untuk UMKM, kafe, dan event di Singkawang lengkap dengan tabel perbandingan bahan.',
};

export default function PaketPage() {
  return (
    <NextShell>
      <section className="shell max-w-5xl space-y-12 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Paket hemat studio Singkawang
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">
            Paket Bundling UMKM &amp; Event
          </h1>
          <p className="max-w-2xl text-sm text-[var(--v2-text-muted)]">
            Lebih hemat hingga 22% dengan paket siap jalan untuk buka toko baru, branding kafe, seminar, atau event komunitas.
          </p>
        </div>

        <div className="grid items-stretch gap-5 md:grid-cols-3">
          {PROMO_BUNDLES.map((bundle, idx) => {
            const savings = bundleSavings(bundle);
            const featured = idx === 1;
            const themeKey = resolveBundleThemeKey(idx, featured);

            return (
              <div key={bundle.id} className={`bundle-stack bundle-theme-${themeKey}`}>
                <div aria-hidden="true" className="bundle-stack-tab" />
                <article className="bundle-stack-card justify-between gap-5 p-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium tabular-nums text-white/80">
                        0{idx + 1}
                        {featured ? ' · Populer' : ''}
                      </span>
                      <span className="rounded-[4px] border border-white/25 bg-black/20 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                        {bundle.badge}
                      </span>
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold tracking-[-0.015em] text-white">{bundle.name}</h2>
                      <p className="mt-1 text-[13px] leading-5 text-white/85">{bundle.description}</p>
                    </div>
                    <div className="border-y border-white/20 py-4">
                      <p className="font-mono text-xs tabular-nums text-white/70 line-through">
                        Normal {rupiah(bundle.normalPrice)}
                      </p>
                      <p className="mt-1 font-mono text-[1.75rem] font-semibold leading-none tabular-nums text-white">
                        {rupiah(bundle.bundlePrice)}
                      </p>
                      <p className="mt-1.5 text-xs tabular-nums text-white/85">
                        Hemat <strong className="font-mono text-white">{rupiah(savings.amount)}</strong> ({savings.percent}%) · {bundle.etaDays}
                      </p>
                    </div>
                    <ul className="space-y-1 text-[13px] text-white/95">
                      {bundle.items.map((item) => (
                        <li key={item} className="flex items-start gap-2 rounded-[6px] px-1 py-1 hover:bg-black/15">
                          <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-white/80" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href="/order"
                    className={`inline-flex min-h-11 w-full items-center justify-between rounded-[6px] px-4 text-xs font-semibold transition-colors ${
                      featured
                        ? 'bg-[#f4f4f5] text-[#111111] hover:bg-[#fafafa]'
                        : 'border border-white/25 bg-black/20 text-white hover:bg-black/30'
                    }`}
                  >
                    <span>Pesan Paket Ini</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </article>
              </div>
            );
          })}
        </div>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--v2-text-base)]">Perbandingan Bahan Cetak Populer</h2>
            <p className="text-sm text-[var(--v2-text-muted)]">
              Pilih material yang paling pas antara kebutuhan indoor, outdoor, daya tahan, dan budget Anda.
            </p>
          </div>
          <div className="oc-card overflow-x-auto oc-chat-scrollbar">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-4 py-3">Bahan</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3 text-right">Mulai / m²</th>
                  <th className="px-4 py-3 text-right">Daya Tahan</th>
                  <th className="px-4 py-3">Paling Cocok Untuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {PRINT_MEDIA_SPECS.map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--v2-row-hover)]">
                    <td className="px-4 py-3 font-medium text-[var(--v2-text-base)]">{m.name}</td>
                    <td className="px-4 py-3 text-xs text-[var(--v2-text-muted)]">{m.environment}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                      {rupiah(m.pricePerM2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                      ~{m.durabilityMonths} bln
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--v2-text-muted)]">{m.bestFor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </NextShell>
  );
}
