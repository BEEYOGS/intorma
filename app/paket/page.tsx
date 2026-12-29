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
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Paket hemat studio Singkawang
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Paket Bundling UMKM &amp; Event
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            Lebih hemat hingga 22% dengan paket siap jalan untuk buka toko baru, branding kafe, seminar, atau event komunitas.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {PROMO_BUNDLES.map((bundle) => {
            const savings = bundleSavings(bundle);
            return (
              <article key={bundle.id} className="card flex flex-col justify-between gap-6 p-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{bundle.name}</h2>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--accent-on-soft)]">
                      {bundle.badge}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{bundle.description}</p>
                  <div>
                    <p className="font-mono text-xs text-[var(--text-muted)] line-through">
                      {rupiah(bundle.normalPrice)}
                    </p>
                    <p className="font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
                      {rupiah(bundle.bundlePrice)}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--success-fg)]">
                      Hemat {rupiah(savings.amount)} ({savings.percent}%) · {bundle.etaDays}
                    </p>
                  </div>
                  <ul className="space-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
                    {bundle.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/order"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Pesan Paket Ini
                </Link>
              </article>
            );
          })}
        </div>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Perbandingan Bahan Cetak Populer</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Pilih material yang paling pas antara kebutuhan indoor, outdoor, daya tahan, dan budget Anda.
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Bahan</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3 text-right">Mulai / m²</th>
                  <th className="px-4 py-3 text-right">Daya Tahan</th>
                  <th className="px-4 py-3">Paling Cocok Untuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {PRINT_MEDIA_SPECS.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{m.environment}</td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--accent)] tabular-nums">
                      {rupiah(m.pricePerM2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      ~{m.durabilityMonths} bln
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{m.bestFor}</td>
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
