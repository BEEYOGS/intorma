import Link from 'next/link';
import { Check, Sparkles } from '../../src/components/ui/d2-icons-client';
import { NextShell } from '../_components/NextShell';
import { bundleSavings, PROMO_BUNDLES } from '../../src/lib/promo-bundle';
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

        <div className="grid gap-6 md:grid-cols-3">
          {PROMO_BUNDLES.map((bundle) => {
            const savings = bundleSavings(bundle);
            return (
              <article key={bundle.id} className="oc-card flex flex-col justify-between gap-6 p-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{bundle.name}</h2>
                    <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--v2-info-fg)]">
                      {bundle.badge}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{bundle.description}</p>
                  <div>
                    <p className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)] line-through">
                      {rupiah(bundle.normalPrice)}
                    </p>
                    <p className="font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                      {rupiah(bundle.bundlePrice)}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-[var(--v2-success-fg)]">
                      Hemat {rupiah(savings.amount)} ({savings.percent}%) · {bundle.etaDays}
                    </p>
                  </div>
                  <ul className="space-y-2 border-t border-[var(--v2-border-muted)] pt-4 text-xs text-[var(--v2-text-muted)]">
                    {bundle.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-text-accent)]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/order"
                  className="oc-btn-contrast inline-flex min-h-11 w-full items-center justify-center rounded-[4px] px-4 text-sm font-semibold"
                >
                  Pesan Paket Ini
                </Link>
              </article>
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
