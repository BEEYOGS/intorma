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
    <section
      id="paket"
      className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] py-10 text-[var(--v2-text-base)] md:py-12"
    >
      <div className="shell">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.6rem]">
              Paket bundling hemat.
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--v2-text-muted)]">
              Gabungan desain dan cetak dengan harga tetap — preview ACC, CMYK ready, revisi minor.
            </p>
          </div>
          <AppLink
            href="/katalog"
            className="oc-btn oc-btn-ghost comfort-target h-9 shrink-0 self-start px-2.5 text-xs sm:self-auto"
          >
            <span>Bandingkan layanan</span>
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </AppLink>
        </div>

        <div className="mt-6 grid grid-cols-1 items-stretch gap-4 md:grid-cols-3 md:gap-5">
          {STUDIO_BUNDLES.map((pkg, idx) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            const themeKey = resolveBundleThemeKey(idx, featured);
            const indexLabel = `0${idx + 1}`;

            return (
              <div key={pkg.id} className={`bundle-stack bundle-theme-${themeKey}`}>
                <div aria-hidden="true" className="bundle-stack-tab" />
                <article className="bundle-stack-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-white">
                      <span aria-hidden="true" className="bundle-dot" />
                      {indexLabel}
                      {featured ? <span className="bundle-badge ml-1">Populer</span> : null}
                    </span>
                    <span className="bundle-badge">Hemat {quote.savingsPercent}%</span>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="text-base font-semibold tracking-[-0.015em] text-white">
                      {pkg.name}
                    </h3>
                    <p className="on-color-ink-soft mt-1 text-xs leading-5">{pkg.tagline}</p>
                  </div>

                  <div className="bundle-divider mt-4 pt-3.5">
                    <p className="on-color-ink-muted font-mono text-[11px] tabular-nums line-through">
                      Normal {rupiah(quote.normalTotal)}
                    </p>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-[1.625rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-white">
                        {rupiah(quote.bundleTotal)}
                      </span>
                      <span className="on-color-ink-muted font-mono text-[11px]">/paket</span>
                    </div>
                    <p className="on-color-ink-soft mt-1.5 text-[11px]">
                      Hemat{' '}
                      <span className="font-mono font-semibold tabular-nums text-white">
                        {rupiah(quote.discountAmount)}
                      </span>
                    </p>
                  </div>

                  <ul className="mt-2 flex-1 divide-y divide-white/15">
                    {pkg.items.map((item) => (
                      <li key={item.label}>
                        <AppLink
                          href={`/order?layanan=${encodeURIComponent(item.serviceId)}&paket=${encodeURIComponent(pkg.id)}`}
                          className="group -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-[6px] px-2 py-1.5 text-[13px] font-medium leading-4 text-white transition-colors hover:bg-black/20"
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <ChevronRight
                              aria-hidden="true"
                              className="on-color-ink-soft size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                            />
                            <span className="min-w-0">{item.label}</span>
                          </span>
                          <span className="on-color-ink-muted shrink-0 font-mono text-[10px] tabular-nums line-through">
                            {rupiah(item.normalPrice)}
                          </span>
                        </AppLink>
                      </li>
                    ))}
                  </ul>

                  <AppLink
                    href={`/order?layanan=${encodeURIComponent(primaryService)}&paket=${encodeURIComponent(pkg.id)}`}
                    className="oc-btn oc-btn-primary mt-3 h-11 w-full justify-between px-3.5 text-xs font-semibold"
                  >
                    <span>Pesan paket</span>
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </article>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center font-mono text-[11px] text-[var(--v2-text-faint)]">
          Harga paket sudah termasuk desain &amp; cetak · tanpa biaya setup tambahan
        </p>
      </div>
    </section>
  );
}
