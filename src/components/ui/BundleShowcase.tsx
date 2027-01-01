import { ArrowUpRight, ChevronRight } from './d2-icons';
import { AppLink } from '../../lib/router';
import {
  STUDIO_BUNDLES,
  calculateBundleQuote,
  resolveBundleThemeKey,
} from '../../lib/bundling-engine';
import { rupiah } from '../../lib/format';

export function BundleShowcase() {
  return (
    <section className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] py-14 text-[var(--v2-text-base)] md:py-20">
      <div className="shell">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[var(--v2-border-muted)] pb-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
              Paket bundling &amp; langganan
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-3xl">
              Lebih hemat dalam satu paket.
            </h2>
            <p className="mt-1.5 text-[13px] leading-5 text-[var(--v2-text-muted)]">
              Gabungan desain dan cetak dengan harga tetap, tanpa biaya setup tambahan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--v2-text-faint)]">
            <span>Preview ACC</span>
            <span aria-hidden="true">·</span>
            <span>CMYK ready</span>
            <span aria-hidden="true">·</span>
            <span>Revisi minor</span>
          </div>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-3">
          {STUDIO_BUNDLES.map((pkg, idx) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            const themeKey = resolveBundleThemeKey(idx, featured);
            const indexLabel = `0${idx + 1}`;

            return (
              <div key={pkg.id} className={`bundle-stack bundle-theme-${themeKey}`}>
                <div aria-hidden="true" className="bundle-stack-tab" />
                <article className="bundle-stack-card p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium tabular-nums text-white/80">
                      {indexLabel}
                      {featured ? ' · Populer' : ''}
                    </span>
                    <span className="inline-flex h-5 items-center rounded-[4px] border border-white/25 bg-black/20 px-2 font-mono text-[10px] font-semibold uppercase tracking-wider tabular-nums text-white">
                      Hemat {quote.savingsPercent}%
                    </span>
                  </div>

                  <div className="mt-4">
                    <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-white">
                      {pkg.name}
                    </h3>
                    <p className="mt-1 min-h-[2.5rem] text-[13px] leading-5 text-white/85">
                      {pkg.tagline}
                    </p>
                  </div>

                  <div className="mt-4 border-y border-white/20 py-4">
                    <p className="font-mono text-[11px] tabular-nums text-white/70 line-through">
                      Normal {rupiah(quote.normalTotal)}
                    </p>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-[1.75rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-white">
                        {rupiah(quote.bundleTotal)}
                      </span>
                      <span className="font-mono text-[11px] text-white/75">/paket</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-white/85">
                      Selisih hemat{' '}
                      <span className="font-mono font-semibold tabular-nums text-white">
                        {rupiah(quote.discountAmount)}
                      </span>
                    </p>
                  </div>

                  <ul className="mt-3 flex-1 space-y-0.5">
                    {pkg.items.map((item) => (
                      <li key={item.label}>
                        <AppLink
                          href={`/order?layanan=${encodeURIComponent(item.serviceId)}&paket=${encodeURIComponent(pkg.id)}`}
                          className="group -mx-2 flex min-h-10 items-center justify-between gap-2 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-black/15"
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <ChevronRight
                              aria-hidden="true"
                              className="size-3.5 shrink-0 text-white/80 transition-transform group-hover:translate-x-0.5"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/70 line-through">
                            {rupiah(item.normalPrice)}
                          </span>
                        </AppLink>
                      </li>
                    ))}
                  </ul>

                  <AppLink
                    href={`/order?layanan=${encodeURIComponent(primaryService)}&paket=${encodeURIComponent(pkg.id)}`}
                    className={`oc-btn mt-5 h-11 w-full justify-between px-4 text-xs font-semibold ${
                      featured
                        ? 'bg-[#f4f4f5] text-[#111111] hover:bg-[#fafafa]'
                        : 'border border-white/25 bg-black/20 text-white hover:bg-black/30'
                    }`}
                  >
                    <span>Pesan paket</span>
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
