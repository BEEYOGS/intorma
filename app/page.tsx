import Link from 'next/link';
import { ArrowRight, Calculator, ChevronRight, ClipboardList, Search, ShieldCheck } from '../src/components/ui/d2-icons-client';
import { NextShell } from './_components/NextShell';
import { storeRepo } from '../server/store';
import { rupiah } from '../src/lib/format';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const services = await storeRepo.getServices(false).catch(() => []);
  const featured = services.slice(0, 6);

  return (
    <NextShell>
      <section className="border-b border-[var(--v2-border-muted)] py-14 md:py-20">
        <div className="shell space-y-8">
          <div className="max-w-2xl space-y-4">
            <p className="inline-flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 font-mono text-[11px] text-[var(--v2-text-muted)]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--v2-success-fg)]" />
              Harga terbuka · Garansi revisi · File aman
            </p>
            <h1 className="text-4xl font-semibold tracking-tight text-[var(--v2-text-base)] md:text-5xl">
              Ide kamu, <span className="border-b-2 border-[var(--v2-bg-accent)] pb-0.5">dibikin kelihatan.</span>
            </h1>
            <p className="text-base text-[var(--v2-text-muted)] md:text-lg">
              Studio desain &amp; cetak digital end-to-end. Hitung harga otomatis, cek pre-press sebelum produksi, dan pantau progres secara real-time.
            </p>
          </div>

          <form action="/katalog" method="GET" role="search" className="flex max-w-xl gap-2">
            <input
              type="search"
              name="q"
              placeholder="Cari layanan (spanduk, stiker, logo, jersey...)"
              className="min-h-11 min-w-0 flex-1 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3.5 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus:outline-none"
            />
            <button
              type="submit"
              className="oc-btn-contrast inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[4px] px-4 text-sm font-semibold"
            >
              <Search aria-hidden="true" className="size-4" />
              Cari
            </button>
          </form>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { href: '/order', title: 'Buat Pesanan', desc: 'Form order + cek pre-press', Icon: ClipboardList },
              { href: '/kalkulator', title: 'Hitung Cetak', desc: 'Estimasi instan server-side', Icon: Calculator },
              { href: '/lacak', title: 'Lacak Pesanan', desc: 'Timeline real-time bertoken', Icon: ShieldCheck },
              { href: '/katalog', title: 'Lihat Katalog', desc: `${services.length} layanan aktif`, Icon: ArrowRight },
            ].map(({ href, title, desc, Icon }) => (
              <Link
                key={href}
                href={href}
                className="oc-card group flex flex-col justify-between gap-2 p-4 transition-colors hover:border-[var(--v2-border-strong)]"
              >
                <Icon aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--v2-text-base)]">{title}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-[var(--v2-text-faint)]">{desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="shell space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">Layanan Unggulan</h2>
              <p className="mt-1 text-sm text-[var(--v2-text-muted)]">
                Seluruh estimasi harga dihitung ulang di server dari database layanan aktif.
              </p>
            </div>
            <Link href="/katalog" className="shrink-0 text-sm font-medium text-[var(--v2-text-accent)] hover:underline">
              Semua layanan →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((service) => (
              <Link
                key={service.id}
                href={`/order?layanan=${encodeURIComponent(service.id)}`}
                className="oc-card flex flex-col justify-between gap-4 p-5 transition-colors hover:border-[var(--v2-border-strong)]"
              >
                <div className="space-y-1.5">
                  <span className="inline-block rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                    {service.category}
                  </span>
                  <h3 className="text-base font-semibold text-[var(--v2-text-base)]">{service.name}</h3>
                  <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{service.blurb}</p>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--v2-border-muted)] pt-3 text-xs">
                  <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                    {service.price_from > 0 ? `Mulai ${rupiah(service.price_from)}` : 'Sesuai brief'}
                  </span>
                  <span className="tabular-nums text-[var(--v2-text-faint)]">±{service.days} hari</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--v2-border-muted)] bg-[#080808] py-14 md:py-20">
        <div className="shell">
          <div className="mx-auto max-w-md text-left">
            <div className="oc-stacked-wrap">
              <div aria-hidden="true" className="oc-stacked-cap" />
              <section className="oc-stacked-card">
                <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                  Fokus hari ini
                </h2>
                <p className="mt-1 text-[13px] leading-5 text-white/80">
                  Mulai dari langkah yang paling dekat dengan kebutuhan cetakmu.
                </p>
                <ul className="mt-4 space-y-0.5">
                  {[
                    { href: '/order', label: 'Mulai pesan sekarang', meta: 'Order' },
                    { href: '/katalog', label: 'Lihat katalog layanan', meta: 'Katalog' },
                    { href: '/kalkulator', label: 'Hitung estimasi cetak', meta: 'Hitung' },
                  ].map((action) => (
                    <li key={action.href}>
                      <Link
                        href={action.href}
                        className="oc-stacked-action group -mx-2 flex min-h-11 items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-white transition-colors"
                      >
                        <ChevronRight className="size-3.5 text-white/75 transition-transform group-hover:translate-x-0.5" />
                        <span>{action.label}</span>
                        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-white/80">
                          {action.meta}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      </section>
    </NextShell>
  );
}
