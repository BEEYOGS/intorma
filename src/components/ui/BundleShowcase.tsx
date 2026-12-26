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

        {/* Seamless 1px Hairline Matrix (Geist × Nyx × in.torma signature shape: rounded-bl-none) */}
        <div className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-2xl rounded-bl-none border border-white/[0.08] bg-white/[0.02] md:grid-cols-3 md:divide-x md:divide-y-0">
          {STUDIO_BUNDLES.map((pkg, idx) => {
            const quote = calculateBundleQuote(pkg);
            const primaryService = pkg.items[0]?.serviceId ?? 'logo';
            const featured = pkg.id === 'event-kit';
            const indexLabel = `0${idx + 1}`;

            return (
              <article
                key={pkg.id}
                className={`group relative flex h-full flex-col p-7 transition-colors duration-300 sm:p-8 ${
                  featured
                    ? 'bg-[#0b0b0e]'
                    : 'bg-[#060608] hover:bg-[#09090c]'
                }`}
              >
                {/* Nyx top beam highlight on featured column */}
                {featured && (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.12),transparent_70%)]"
                    />
                  </>
                )}

                {/* Index + Badge */}
                <div className="relative flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] tracking-[0.14em] text-zinc-500">
                    {indexLabel}
                    {featured ? ' · PALING HEMAT' : ''}
                  </span>
                  <span
                    className={`rounded-md rounded-bl-none border px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] ${
                      featured
                        ? 'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300'
                    }`}
                  >
                    -{quote.savingsPercent}%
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
                  <p className="font-mono text-[11px] tabular-nums text-zinc-600 line-through">
                    {rupiah(quote.normalTotal)}
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-display text-[2.5rem] font-medium leading-none tracking-[-0.05em] tabular-nums text-white sm:text-[2.75rem]">
                      {rupiah(quote.bundleTotal)}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">/paket</span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-zinc-500">
                    Hemat <span className="font-mono text-zinc-300">{rupiah(quote.discountAmount)}</span> dibanding harga satuan.
                  </p>
                </div>

                {/* Precision CTA (signature shape: rounded-bl-none) */}
                <AppLink
                  href={`/order?layanan=${encodeURIComponent(primaryService)}`}
                  className={`relative mt-7 inline-flex min-h-11 w-full items-center justify-between rounded-lg rounded-bl-none px-4 text-[13px] font-medium transition-all duration-200 ${
                    featured
                      ? 'bg-zinc-50 text-zinc-950 hover:bg-white'
                      : 'border border-white/12 bg-white/[0.03] text-zinc-100 hover:border-white/25 hover:bg-white/[0.08]'
                  }`}
                >
                  <span>Pesan paket</span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </AppLink>

                {/* Spec List */}
                <ul className="relative mt-8 flex-1 space-y-3 border-t border-white/[0.07] pt-6">
                  {pkg.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-3 text-[13px]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2.5 text-zinc-200">
                        <Check
                          aria-hidden="true"
                          className={`size-3.5 shrink-0 ${featured ? 'text-[var(--accent)]' : 'text-zinc-500'}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-600 line-through">
                        {rupiah(item.normalPrice)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Micro Footer Metadata */}
                <div className="relative mt-8 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/[0.06] pt-4 font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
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
