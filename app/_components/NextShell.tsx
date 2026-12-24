import Link from 'next/link';

const NAV_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Kalkulator' },
  { href: '/order', label: 'Pesan' },
  { href: '/lacak', label: 'Lacak' },
] as const;

export function NextShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="shell flex h-16 items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-flex size-7 items-center justify-center rounded-md bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
              in
            </span>
            <span className="text-base">in.torma</span>
          </Link>

          <nav aria-label="Navigasi utama" className="flex items-center gap-1 sm:gap-2">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="konten" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-8">
        <div className="shell flex flex-col items-start justify-between gap-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} in.torma — Studio Desain &amp; Cetak</p>
          <p>Next.js App Router · TypeScript · Tailwind CSS v4</p>
        </div>
      </footer>
    </div>
  );
}
