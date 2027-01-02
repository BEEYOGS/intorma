import { AppLink } from '../../lib/router';
import { ArrowRight, Check, Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { bundleSavings, PROMO_BUNDLES } from '../../lib/promo-bundle';
import { resolveBundleThemeKey } from '../../lib/bundling-engine';
import { PRINT_MEDIA_SPECS } from '../../lib/price-compare';
import { rupiah } from '../../lib/format';

export function PaketPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-8 py-8 md:py-12">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-3xl">
            Paket Bundling UMKM &amp; Event
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
            Lebih hemat hingga 22% dengan paket siap jalan untuk buka toko baru, branding kafe, seminar, atau event komunitas di Singkawang.
          </p>
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-3 md:gap-5">
          {PROMO_BUNDLES.map((bundle, idx) => {
            const savings = bundleSavings(bundle);
            const featured = idx === 1;
            const themeKey = resolveBundleThemeKey(idx, featured);

            return (
              <div
                key={bundle.id}
                className={`bundle-stack bundle-theme-${themeKey}${featured ? ' bundle-stack-featured' : ''}`}
              >
                <div aria-hidden="true" className="bundle-stack-tab-back" />
                <div aria-hidden="true" className="bundle-stack-tab" />
                <article className="bundle-stack-card justify-between p-5 sm:p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tabular-nums text-white">
                        <span aria-hidden="true" className="bundle-dot" />
                        0{idx + 1}
                        {featured ? (
                          <span className="bundle-popular-pill">
                            <Sparkles aria-hidden="true" className="size-2.5" />
                            <span>Populer</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="bundle-badge">{bundle.badge}</span>
                    </div>
                    <div className="mt-4">
                      <h2 className="text-[1.125rem] font-semibold tracking-[-0.02em] text-white">
                        {bundle.name}
                      </h2>
                      <p className="on-color-ink-soft mt-1 text-[12.5px] leading-5">
                        {bundle.description}
                      </p>
                    </div>
                    <div className="bundle-divider mt-5 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="on-color-ink-muted font-mono text-[11px] tabular-nums line-through">
                          Normal {rupiah(bundle.normalPrice)}
                        </span>
                        <span className="bundle-savings-pill">
                          -{rupiah(savings.amount)}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-[2rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-white">
                        {rupiah(bundle.bundlePrice)}
                      </p>
                      <p className="on-color-ink-soft mt-1.5 text-[11px] tabular-nums">
                        Hemat {savings.percent}% · {bundle.etaDays}
                      </p>
                    </div>
                    <ul className="on-color-ink-soft mt-5 divide-y divide-white/15 border-t border-white/15 text-[13px]">
                      {bundle.items.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 py-2 leading-4">
                          <span aria-hidden="true" className="bundle-check mt-0.5">
                            <Check className="size-3" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-5 space-y-2.5 pt-1">
                    <p className="on-color-ink-muted flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.06em]">
                      <span>{bundle.items.length} item termasuk</span>
                      <span>Harga tetap</span>
                    </p>
                    <AppLink href="/order" className="bundle-cta group/cta">
                      <span>Pesan Paket Ini</span>
                      <ArrowRight
                        className="size-4 transition-transform duration-150 group-hover/cta:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </AppLink>
                  </div>
                </article>
              </div>
            );
          })}
        </div>

        <section className="space-y-4">
          <div>
            <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.6rem]">
              Perbandingan Bahan Cetak Populer
            </h2>
            <p className="mt-1 text-[13px] text-[var(--v2-text-muted)]">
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
          </main>
      <Footer />
    </div>
  );
}
