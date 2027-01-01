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
      <section className="border-b border-[var(--v2-border-muted)] py-8 md:py-10">
        <div className="shell grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] text-[var(--v2-text-faint)]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--v2-success-fg)]" />
              in.torma · Singkawang · Desain &amp; Cetak
            </p>
            <h1 className="max-w-[20ch] text-3xl font-semibold leading-[1.1] tracking-[-0.035em] text-balance text-[var(--v2-text-base)] sm:text-4xl lg:text-[2.5rem]">
              Desain &amp; cetak presisi,{' '}
              <span className="text-[var(--v2-text-muted)]">harga jelas sejak awal.</span>
            </h1>
            <p className="max-w-lg text-[13.5px] leading-[1.55] text-[var(--v2-text-muted)]">
              Hitung spesifikasi otomatis, pesan online tanpa tebak biaya, dan pantau progres
              produksi dari satu kode pesanan.
            </p>

            <form
              action="/katalog"
              method="GET"
              role="search"
              className="flex w-full max-w-lg items-center gap-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1"
            >
              <Search aria-hidden="true" className="ml-2 size-4 shrink-0 text-[var(--v2-text-faint)]" />
              <input
                type="search"
                name="q"
                aria-label="Cari layanan"
                placeholder="Cari spanduk, logo, kartu nama, kaos..."
                className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-[13px] text-[var(--v2-text-base)] outline-none placeholder:text-[var(--v2-text-faint)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
              />
              <button
                type="submit"
                className="oc-btn oc-btn-primary h-11 shrink-0 cursor-pointer px-4 text-xs font-semibold"
              >
                Cari
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/order"
                className="oc-btn oc-btn-primary h-11 px-4 text-xs font-semibold"
              >
                <span>Mulai pesan</span>
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
              {[
                { href: '/kalkulator', label: 'Hitung cetak', Icon: Calculator },
                { href: '/lacak', label: 'Lacak', Icon: ShieldCheck },
                { href: '/katalog', label: `Katalog (${services.length})`, Icon: ClipboardList },
              ].map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="oc-btn oc-btn-ghost h-11 px-3 text-xs font-medium"
                >
                  <Icon aria-hidden="true" className="size-3.5 text-[var(--v2-text-faint)]" />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="oc-stacked-wrap mx-auto max-w-md lg:ml-auto lg:mr-0">
              <div aria-hidden="true" className="oc-stacked-cap" />
              <section className="oc-stacked-card">
                <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                  Fokus hari ini
                </h2>
                <p className="on-color-ink-soft mt-1 text-[13px] leading-5">
                  Mulai dari langkah yang paling dekat dengan kebutuhan cetakmu.
                </p>
                <ul className="mt-4 space-y-0.5">
                  {[
                    { href: '/order', label: 'Buat pesanan baru', meta: 'Order' },
                    { href: '/kalkulator', label: 'Hitung estimasi cetak', meta: 'Hitung' },
                    { href: '/lacak', label: 'Lacak kode pesanan', meta: 'Lacak' },
                    { href: '/katalog', label: 'Lihat katalog layanan', meta: 'Katalog' },
                  ].map((action) => (
                    <li key={action.href}>
                      <Link
                        href={action.href}
                        className="oc-stacked-action group -mx-2 flex min-h-11 items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-white transition-colors"
                      >
                        <ChevronRight className="on-color-ink-soft size-3.5 transition-transform group-hover:translate-x-0.5" />
                        <span>{action.label}</span>
                        <span className="on-color-ink-soft ml-auto font-mono text-[10px] uppercase tracking-wider">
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

      <section className="py-10 md:py-12">
        <div className="shell space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.6rem]">
                Layanan unggulan
              </h2>
              <p className="mt-1 text-[13px] text-[var(--v2-text-muted)]">
                Seluruh estimasi harga dihitung ulang di server dari database layanan aktif.
              </p>
            </div>
            <Link
              href="/katalog"
              className="oc-btn oc-btn-ghost h-9 shrink-0 self-start px-2.5 text-xs sm:self-auto"
            >
              Semua layanan
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>

          <div className="grid gap-px overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((service) => (
              <Link
                key={service.id}
                href={`/order?layanan=${encodeURIComponent(service.id)}`}
                className="group flex flex-col bg-[var(--v2-bg-base)] p-4 transition-colors hover:bg-[var(--v2-bg-layer-01)] sm:p-5"
              >
                <span className="oc-tag w-fit uppercase">{service.category}</span>
                <h3 className="mt-3 text-[14px] font-semibold text-[var(--v2-text-base)]">
                  {service.name}
                </h3>
                <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.5] text-[var(--v2-text-muted)]">
                  {service.blurb}
                </p>
                <div className="mt-auto pt-4">
                  <div className="flex items-center justify-between border-t border-[var(--v2-border-muted)] pt-3 text-xs">
                    <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                      {service.price_from > 0 ? `Mulai ${rupiah(service.price_from)}` : 'Sesuai brief'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--v2-text-faint)]">
                      ±{service.days} hari
                      <ArrowRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </NextShell>
  );
}
