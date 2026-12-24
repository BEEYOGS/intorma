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
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="shell relative flex h-16 items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-flex size-7 items-center justify-center rounded-md bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
              in
            </span>
            <span className="text-base">in.torma</span>
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {PRIMARY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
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

      <footer className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-10">
        <div className="shell grid gap-8 text-xs text-[var(--text-muted)] sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2 lg:col-span-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              in.torma — Studio Desain &amp; Cetak
            </p>
            <p className="max-w-sm leading-relaxed">
              Singkawang, Kalimantan Barat. Layanan desain grafis, cetak spanduk, stiker,
              apparel DTF, batch jersey, dan instalasi signage dalam satu sistem terintegrasi.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Pelanggan
            </p>
            <ul className="space-y-1.5">
              <li><Link href="/katalog" className="hover:text-[var(--text-primary)]">Katalog Layanan</Link></li>
              <li><Link href="/kalkulator" className="hover:text-[var(--text-primary)]">Kalkulator Cetak</Link></li>
              <li><Link href="/portal" className="hover:text-[var(--text-primary)]">Portal Pesanan</Link></li>
              <li><Link href="/pesan" className="hover:text-[var(--text-primary)]">Chat Studio</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Bantuan
            </p>
            <ul className="space-y-1.5">
              <li><Link href="/ulasan" className="hover:text-[var(--text-primary)]">Ulasan Klien</Link></li>
              <li><Link href="/faq" className="hover:text-[var(--text-primary)]">FAQ</Link></li>
              <li><Link href="/download" className="hover:text-[var(--text-primary)]">Panduan File &amp; PWA</Link></li>
              <li><Link href="/admin/login" className="hover:text-[var(--text-primary)]">Console Admin</Link></li>
            </ul>
          </div>
        </div>
        <div className="shell mt-8 flex flex-col items-start justify-between gap-2 border-t border-[var(--border)] pt-6 text-[11px] text-[var(--text-muted)] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} in.torma. Hak cipta dilindungi.</p>
          <p>Singkawang · Indonesia</p>
        </div>
      </footer>
    </div>
  );
}
