import { ArrowUpRight, Check } from './d2-icons';
import { AppLink } from '../../lib/router';
import { STUDIO_BUNDLES, calculateBundleQuote } from '../../lib/bundling-engine';
import { rupiah } from '../../lib/format';

export function BundleShowcase() {
  return (
    <section className="border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] py-14 text-[var(--v2-text-base)] md:py-20">
      <div className="shell">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[var(--v2-border-muted)] pb-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
              Paket bundling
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

        <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-3">
          {STUDIO_BUNDLES.map((pkg, idx) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            const indexLabel = `0${idx + 1}`;

            return (
              <article
                key={pkg.id}
                className={`flex h-full flex-col rounded-[6px] border-[0.5px] bg-[var(--v2-bg-layer-01)] p-5 transition-colors sm:p-6 ${
                  featured
                    ? 'border-[var(--v2-info-border)]'
                    : 'border-[var(--v2-border-muted)] hover:border-[var(--v2-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                    {indexLabel}
                    {featured ? ' · Populer' : ''}
                  </span>
                  <span
                    className={
                      featured
                        ? 'inline-flex h-5 items-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-1.5 font-mono text-[10px] font-medium tabular-nums text-[var(--v2-info-fg)]'
                        : 'oc-tag tabular-nums'
                    }
                  >
                    Hemat {quote.savingsPercent}%
                  </span>
                </div>

                <div className="mt-4">
                  <h3 className="text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                    {pkg.name}
                  </h3>
                  <p className="mt-1 min-h-[2.5rem] text-[13px] leading-5 text-[var(--v2-text-muted)]">
                    {pkg.tagline}
                  </p>
                </div>

                <div className="mt-5 border-y border-[var(--v2-border-muted)] py-4">
                  <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)] line-through">
                    Normal {rupiah(quote.normalTotal)}
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--v2-text-base)]">
                      {rupiah(quote.bundleTotal)}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--v2-text-faint)]">/paket</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--v2-text-muted)]">
                    Selisih hemat{' '}
                    <span className="font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                      {rupiah(quote.discountAmount)}
                    </span>
                  </p>
                </div>

                <ul className="mt-4 flex-1 space-y-2">
                  {pkg.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-3 text-[13px]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-[var(--v2-text-base)]">
                        <Check
                          aria-hidden="true"
                          className={`size-3.5 shrink-0 ${
                            featured ? 'text-[var(--v2-info-fg)]' : 'text-[var(--v2-success-fg)]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)] line-through">
                        {rupiah(item.normalPrice)}
                      </span>
                    </li>
                  ))}
                </ul>

                <AppLink
                  href={`/order?layanan=${encodeURIComponent(primaryService)}&paket=${encodeURIComponent(pkg.id)}`}
                  className={`oc-btn mt-6 h-10 w-full justify-between px-3.5 text-xs font-semibold ${
                    featured ? 'oc-btn-primary' : 'oc-btn-neutral'
                  }`}
                >
                  <span>Pesan paket</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </AppLink>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
