import Link from 'next/link';
import { ArrowRight, ChevronRight } from '../../src/components/ui/d2-icons-client';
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
      <section className="shell max-w-5xl space-y-8 py-8 md:py-10">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-3xl">
            Paket Bundling UMKM &amp; Event
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
            Lebih hemat hingga 22% dengan paket siap jalan untuk buka toko baru, branding kafe, seminar, atau event komunitas di Singkawang.
          </p>
        </div>

        <div className="grid items-stretch gap-4 md:grid-cols-3 md:gap-5">
          {PROMO_BUNDLES.map((bundle, idx) => {
            const savings = bundleSavings(bundle);
            const featured = idx === 1;
            const themeKey = resolveBundleThemeKey(idx, featured);

            return (
              <div key={bundle.id} className={`bundle-stack bundle-theme-${themeKey}`}>
                <div aria-hidden="true" className="bundle-stack-tab" />
                <article className="bundle-stack-card justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-white">
                        <span aria-hidden="true" className="bundle-dot" />
                        0{idx + 1}
                        {featured ? <span className="bundle-badge ml-1">Populer</span> : null}
                      </span>
                      <span className="bundle-badge">{bundle.badge}</span>
                    </div>
                    <div className="mt-3.5">
                      <h2 className="text-base font-semibold tracking-[-0.015em] text-white">{bundle.name}</h2>
                      <p className="on-color-ink-soft mt-1 text-xs leading-5">{bundle.description}</p>
                    </div>
                    <div className="bundle-divider mt-4 pt-3.5">
                      <p className="on-color-ink-muted font-mono text-[11px] tabular-nums line-through">
                        Normal {rupiah(bundle.normalPrice)}
                      </p>
                      <p className="mt-1 font-mono text-[1.625rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-white">
                        {rupiah(bundle.bundlePrice)}
                      </p>
                      <p className="on-color-ink-soft mt-1.5 text-[11px] tabular-nums">
                        Hemat <strong className="font-mono text-white">{rupiah(savings.amount)}</strong> ({savings.percent}%) · {bundle.etaDays}
                      </p>
                    </div>
                    <ul className="on-color-ink-soft mt-2 divide-y divide-white/15 text-[13px]">
                      {bundle.items.map((item) => (
                        <li key={item} className="flex items-start gap-2 py-1.5 leading-4">
                          <ChevronRight className="on-color-ink-soft mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href="/order"
                    className="oc-btn oc-btn-primary mt-3 h-11 w-full justify-between px-3.5 text-xs font-semibold"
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
    </NextShell>
  );
}
