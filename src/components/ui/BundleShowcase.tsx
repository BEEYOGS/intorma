import { ArrowRight, Check, Sparkles } from './d2-icons';
import { AppLink } from '../../lib/router';
import { STUDIO_BUNDLES, calculateBundleQuote } from '../../lib/bundling-engine';
import { rupiah } from '../../lib/format';

export function BundleShowcase() {
  return (
    <section className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-12 sm:py-16">
      <div className="shell">
        <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow inline-flex items-center gap-1.5">
              <Sparkles aria-hidden="true" className="size-3.5 text-[var(--accent-on-soft)]" />
              Paket bundling hemat
            </p>
            <h2 className="display-3 mt-2">Lebih hemat dalam satu paket.</h2>
          </div>
          <p className="max-w-md text-sm text-[var(--text-secondary)]">
            Kombinasi layanan populer untuk usaha baru, event, dan branding kemasan.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STUDIO_BUNDLES.map((pkg) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            return (
              <article
                key={pkg.id}
                className="card flex h-full flex-col justify-between p-5 transition-colors hover:border-[var(--accent)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                      {pkg.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-[var(--success)]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--success-fg)]">
                      Hemat {quote.savingsPercent}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {pkg.tagline}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-[var(--border)] pt-4">
                    {pkg.items.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Check aria-hidden="true" className="size-3.5 shrink-0 text-[var(--success)]" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)] line-through">
                          {rupiah(item.normalPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-[var(--border)] pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)]">Total paket</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-[var(--accent)]">
                      {rupiah(quote.bundleTotal)}
                    </span>
                  </div>
                  <AppLink
                    href={`/order?layanan=${encodeURIComponent(primaryService)}`}
                    className="btn btn-tint btn-sm mt-3 w-full"
                  >
                    <span>Pesan paket ini</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
