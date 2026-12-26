import { ArrowRight, Check, MessageCircle, ShieldCheck, Sparkles } from './d2-icons';
import { AppLink } from '../../lib/router';
import { STUDIO_BUNDLES, calculateBundleQuote } from '../../lib/bundling-engine';
import { rupiah } from '../../lib/format';

export function BundleShowcase() {
  return (
    <section className="border-t border-[var(--border)] bg-[var(--bg)] py-14 sm:py-20">
      <div className="shell">
        <div className="mx-auto mb-6 max-w-2xl text-center">
          <p className="eyebrow inline-flex items-center gap-1.5">
            <Sparkles aria-hidden="true" className="size-3.5 text-[var(--accent-on-soft)]" />
            Paket bundling hemat
          </p>
          <h2 className="display-3 mt-2">Lebih hemat dalam satu paket.</h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Kombinasi layanan populer untuk usaha baru, event, dan branding kemasan.
          </p>
        </div>

        {/* Top Trust Bar */}
        <div className="mb-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Check aria-hidden="true" className="size-3.5 text-[var(--success)]" />
            Tanpa biaya setup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
            Preview ACC sebelum cetak
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle aria-hidden="true" className="size-3.5 text-[var(--info)]" />
            Konsultasi WA cepat
          </span>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-3">
          {STUDIO_BUNDLES.map((pkg) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            return (
              <article
                key={pkg.id}
                className={`relative flex h-full flex-col rounded-2xl border p-6 transition-colors ${
                  featured
                    ? 'border-[var(--accent)] bg-[var(--bg-subtle)] shadow-[0_0_0_1px_var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                {/* Header + Savings Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {featured && (
                      <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                        Paling hemat
                      </p>
                    )}
                    <h3 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                      {pkg.name}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--accent-on-soft)]">
                    Hemat {quote.savingsPercent}%
                  </span>
                </div>

                <p className="mt-2 min-h-[2.5rem] text-xs leading-relaxed text-[var(--text-muted)]">
                  {pkg.tagline}
                </p>

                {/* Dominant Price Block */}
                <div className="mt-5">
                  <p className="font-mono text-xs tabular-nums text-[var(--text-muted)] line-through">
                    {rupiah(quote.normalTotal)}
                  </p>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-[2.1rem]">
                      {rupiah(quote.bundleTotal)}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">/paket</span>
                  </div>
                </div>

                {/* Primary CTA */}
                <AppLink
                  href={`/order?layanan=${encodeURIComponent(primaryService)}`}
                  className={`mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
                    featured
                      ? 'bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90'
                      : 'border border-[var(--border-strong)] bg-transparent text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span>Pesan paket ini</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </AppLink>

                <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Hemat <strong className="text-[var(--text-secondary)]">{rupiah(quote.discountAmount)}</strong> dibanding pesan satuan. Gratis revisi minor sebelum naik cetak.
                </p>

                {/* Divider + Included Items */}
                <ul className="mt-5 flex-1 space-y-2.5 border-t border-[var(--border)] pt-5">
                  {pkg.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Check aria-hidden="true" className="size-4 shrink-0 text-[var(--success)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)] line-through">
                        {rupiah(item.normalPrice)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Bottom Bonus Pills */}
                <div className="mt-5 flex flex-wrap gap-1.5 pt-2">
                  <span className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)]">
                    Free mockup ACC
                  </span>
                  <span className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)]">
                    Siap cetak CMYK
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
