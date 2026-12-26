import { ArrowUpRight, Check } from './d2-icons';
import { AppLink } from '../../lib/router';
import { STUDIO_BUNDLES, calculateBundleQuote } from '../../lib/bundling-engine';
import { rupiah } from '../../lib/format';

export function BundleShowcase() {
  return (
    <section className="relative overflow-hidden border-t border-[var(--border)] bg-[#050506] py-20 text-zinc-100 sm:py-28">
      {/* Subtle architectural spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[72rem] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.055),transparent_70%)]"
      />

      <div className="shell relative">
        {/* Geist Asymmetric Header */}
        <div className="mb-12 flex flex-col justify-between gap-6 border-b border-white/[0.08] pb-8 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
              Paket Bundling · Studio in.torma
            </p>
            <h2 className="mt-3 font-display text-3xl font-medium tracking-[-0.04em] text-white sm:text-5xl">
              Lebih hemat dalam
              <span className="text-zinc-500"> satu paket.</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1 rounded-full bg-emerald-400" aria-hidden="true" />
              Tanpa biaya setup
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              Preview ACC
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1 rounded-full bg-zinc-400" aria-hidden="true" />
              WA cepat
            </span>
          </div>
        </div>

        {/* 3 Separate Signature Cards (rounded-2xl rounded-bl-none on EVERY card) */}
        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-3">
          {STUDIO_BUNDLES.map((pkg, idx) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            const indexLabel = `0${idx + 1}`;

            return (
              <article
                key={pkg.id}
                className={`group relative flex h-full flex-col overflow-hidden rounded-2xl rounded-bl-none border p-7 transition-all duration-300 sm:p-8 ${
                  featured
                    ? 'border-[var(--accent)]/60 bg-[#0d0d11] shadow-[0_18px_50px_rgba(0,0,0,0.5)]'
                    : 'border-white/[0.1] bg-[#08080b] hover:border-white/25'
                }`}
              >
                {/* Nyx top spotlight beam on featured card */}
                {featured && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.14),transparent_70%)]"
                    />
                  </>
                )}

                {/* Index + Badge */}
                <div className="relative flex items-center justify-between gap-3">
                  <span
                    className={`font-mono text-[11px] font-medium tracking-[0.14em] ${
                      featured ? 'text-[var(--accent)]' : 'text-zinc-500'
                    }`}
                  >
                    {indexLabel}
                    {featured ? ' · PALING HEMAT' : ''}
                  </span>
                  <span
                    className={`rounded-md rounded-bl-none border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] ${
                      featured
                        ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'border-white/12 bg-white/[0.04] text-zinc-200'
                    }`}
                  >
                    Hemat {quote.savingsPercent}%
                  </span>
                </div>

                {/* Title & Tagline */}
                <div className="relative mt-6">
                  <h3 className="font-display text-2xl font-medium tracking-[-0.03em] text-white">
                    {pkg.name}
                  </h3>
                  <p className="mt-2 min-h-[2.6rem] text-[13px] leading-relaxed text-zinc-400">
                    {pkg.tagline}
                  </p>
                </div>

                {/* Price Block */}
                <div className="relative mt-7">
                  <p className="font-mono text-xs tabular-nums text-zinc-500 line-through">
                    Normal {rupiah(quote.normalTotal)}
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-display text-[2.45rem] font-medium leading-none tracking-[-0.045em] tabular-nums text-white sm:text-[2.65rem]">
                      {rupiah(quote.bundleTotal)}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">/paket</span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-zinc-400">
                    Hemat <span className="font-mono font-semibold text-white">{rupiah(quote.discountAmount)}</span> dibanding pesan satuan.
                  </p>
                </div>

                {/* Cohesive Brand CTA (signature shape: rounded-bl-none) */}
                <AppLink
                  href={`/order?layanan=${encodeURIComponent(primaryService)}&paket=${encodeURIComponent(pkg.id)}`}
                  className={`relative mt-7 inline-flex min-h-11 w-full items-center justify-between rounded-lg rounded-bl-none px-4 text-[13px] font-semibold transition-all duration-200 ${
                    featured
                      ? 'bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90'
                      : 'border border-white/15 bg-white/[0.04] text-zinc-100 hover:border-[var(--accent)]/60 hover:bg-white/[0.08]'
                  }`}
                >
                  <span>Pesan paket</span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </AppLink>

                {/* Clear Spec List */}
                <div className="relative mt-8 flex-1 border-t border-white/[0.08] pt-5">
                  <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                    Sudah termasuk
                  </p>
                  <ul className="space-y-2.5">
                    {pkg.items.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center justify-between gap-3 text-[13px]"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2.5 text-zinc-100">
                          <Check
                            aria-hidden="true"
                            className={`size-3.5 shrink-0 ${featured ? 'text-[var(--accent)]' : 'text-emerald-400'}`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 line-through">
                          {rupiah(item.normalPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Micro Footer Metadata */}
                <div className="relative mt-7 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-white/[0.08] pt-4 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-400">
                  <span>Free mockup ACC</span>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <span>CMYK ready</span>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <span>Revisi minor</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
