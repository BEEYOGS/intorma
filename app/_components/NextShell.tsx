import Link from 'next/link';
import { NextMobileNav } from './NextMobileNav';

const PRIMARY_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Kalkulator' },
  { href: '/order', label: 'Pesan' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/portal', label: 'Portal' },
  { href: '/ulasan', label: 'Ulasan' },
  { href: '/faq', label: 'FAQ' },
] as const;

const MOBILE_LINKS = [
  ...PRIMARY_LINKS,
  { href: '/pesan', label: 'Chat Studio' },
  { href: '/download', label: 'Panduan File & PWA' },
  { href: '/admin/login', label: 'Panel Admin' },
] as const;

export function NextShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <header className="sticky top-0 z-30 border-b border-[var(--v2-border-muted)] bg-[#080808]/95 backdrop-blur-xl">
        <div className="shell relative flex h-12 items-center justify-between gap-4">
          <Link href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
            <img
              src="/int.svg"
              alt="in.torma"
              width={11811}
              height={2545}
              className="block h-5 w-auto select-none object-contain md:h-[22px]"
              draggable={false}
            />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {PRIMARY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-md px-3 text-[13px] font-medium text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <NextMobileNav links={MOBILE_LINKS} />
        </div>
      </header>

      <main id="konten" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-[var(--v2-border-muted)] bg-[#080808] py-10">
        <div className="shell grid gap-8 text-xs text-[var(--v2-text-muted)] sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 lg:col-span-2">
            <Link href="/" aria-label="in.torma beranda" className="inline-flex min-h-11 shrink-0 items-center">
              <img
                src="/int.svg"
                alt="in.torma"
                width={11811}
                height={2545}
                className="block h-6 w-auto select-none object-contain"
                draggable={false}
              />
            </Link>
            <p className="max-w-sm leading-relaxed">
              Singkawang, Kalimantan Barat. Layanan desain grafis, cetak spanduk, stiker,
              apparel DTF, batch jersey, dan instalasi signage dalam satu sistem terintegrasi.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-muted)]">
              Pelanggan
            </p>
            <ul className="space-y-0">
              <li><Link href="/katalog" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Katalog Layanan</Link></li>
              <li><Link href="/kalkulator" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Kalkulator Cetak</Link></li>
              <li><Link href="/portal" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Portal Pesanan</Link></li>
              <li><Link href="/pesan" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Chat Studio</Link></li>
            </ul>
          </div>
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-muted)]">
              Bantuan
            </p>
            <ul className="space-y-0">
              <li><Link href="/ulasan" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Ulasan Klien</Link></li>
              <li><Link href="/faq" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">FAQ</Link></li>
              <li><Link href="/download" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Panduan File &amp; PWA</Link></li>
              <li><Link href="/admin/login" className="inline-flex min-h-11 items-center hover:text-[var(--v2-text-base)]">Console Admin</Link></li>
            </ul>
          </div>
        </div>
        <div className="shell mt-8 flex flex-col items-start justify-between gap-2 border-t border-[var(--v2-border-base)] pt-6 text-[11px] text-[var(--v2-text-muted)] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} in.torma. Hak cipta dilindungi.</p>
          <p>Singkawang · Indonesia</p>
        </div>
      </footer>
    </div>
  );
}
