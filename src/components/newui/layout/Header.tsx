import React, { useEffect, useState } from 'react';
import { Download, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { AppLink, useApp } from '../../../lib/newui/router';
import { BrandLogo } from '../ui/BrandLogo';

const NAV_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Hitung Cetak' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/faq', label: 'FAQ' },
] as const;

export function Header() {
  const { location, theme, toggleTheme } = useApp();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`no-print sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-200 ${
        scrolled
          ? 'border-zinc-200/90 dark:border-zinc-800/90 bg-[#fafafa]/78 dark:bg-[#09090b]/78 backdrop-blur-xl shadow-[0_8px_28px_-18px_rgba(0,0,0,0.22)] dark:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.85)]'
          : 'border-zinc-200 dark:border-zinc-800/80 bg-[#fafafa]/92 dark:bg-[#09090b]/92 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-14 md:h-16 max-w-[1200px] items-center justify-between gap-4 md:gap-8 px-4 sm:px-6">
        {/* Zone 1: Exact in.torma Brand SVG */}
        <AppLink
          href="/"
          aria-label="in.torma beranda"
          className="inline-flex items-center whitespace-nowrap shrink-0"
        >
          <BrandLogo className="h-5 md:h-6 w-auto" />
        </AppLink>

        {/* Zone 2: 4 single-line text navigation links (Desktop) */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => {
            const active =
              location.pathname === item.href ||
              location.pathname.startsWith(item.href + '/');
            return (
              <AppLink
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'text-zinc-950 dark:text-zinc-50 underline underline-offset-8 decoration-[#0070f3] decoration-2'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
              </AppLink>
            );
          })}
        </nav>

        {/* Zone 3: Desktop primary CTA + App Download & Admin icon + Mobile quick utilities */}
        <div className="flex items-center gap-2 shrink-0">
          <AppLink
            href="/download"
            title="Unduh Aplikasi"
            aria-label="Unduh Aplikasi"
            className="intorma-pill hidden md:inline-flex size-9 items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
          >
            <Download aria-hidden="true" className="size-4" />
          </AppLink>

          <AppLink
            href="/admin"
            title="Masuk Konsol Admin"
            aria-label="Masuk Konsol Admin"
            className="intorma-pill hidden md:inline-flex size-9 items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
          >
            <ShieldCheck aria-hidden="true" className="size-4" />
          </AppLink>

          <AppLink
            href="/order"
            className="intorma-pill comfort-target hidden md:inline-flex items-center justify-center whitespace-nowrap shrink-0 bg-zinc-950 px-4 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Mulai Pesan
          </AppLink>

          {/* Mobile quick access: Portal, Unduh App, Admin & Theme */}
          <div className="flex md:hidden items-center gap-1.5">
            <AppLink
              href="/masuk"
              aria-label="Portal klien"
              className="intorma-pill inline-flex min-h-[40px] items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
            >
              <User aria-hidden="true" className="size-3.5" />
              <span>Portal</span>
            </AppLink>
            <AppLink
              href="/download"
              title="Unduh Aplikasi"
              aria-label="Unduh Aplikasi"
              className="intorma-pill inline-flex size-[40px] items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <Download aria-hidden="true" className="size-4" />
            </AppLink>
            <AppLink
              href="/admin"
              title="Masuk Konsol Admin"
              aria-label="Masuk Konsol Admin"
              className="intorma-pill inline-flex size-[40px] items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <ShieldCheck aria-hidden="true" className="size-4" />
            </AppLink>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
              className="intorma-pill inline-flex size-[40px] items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              {theme === 'dark' ? (
                <Sun aria-hidden="true" className="size-4" />
              ) : (
                <Moon aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

