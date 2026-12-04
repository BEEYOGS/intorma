import React, { useEffect, useState } from 'react';
import { AppLink, useApp } from '../../lib/router';
import { BrandLogo } from '../ui/BrandLogo';

const NAV_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Hitung Cetak' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/ulasan', label: 'Ulasan' },
  { href: '/faq', label: 'FAQ' },
] as const;

export function Header() {
  const { location } = useApp();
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
      className={`no-print sticky top-0 z-50 border-b border-[var(--border)] transition-[background-color,backdrop-filter] duration-150 ${
        scrolled
          ? 'bg-white/82 dark:bg-black/82 backdrop-blur-xl'
          : 'bg-white/95 dark:bg-black/95 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-14 md:h-16 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <AppLink
          href="/"
          aria-label="in.torma beranda"
          className="inline-flex items-center whitespace-nowrap shrink-0"
        >
          <BrandLogo className="h-5 md:h-[22px] w-auto" />
        </AppLink>

        {/* Zone 2: Primary Navigation Links */}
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
                    ? 'text-[var(--text-primary)] underline underline-offset-8 decoration-[#0070f3] decoration-2'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </AppLink>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <AppLink
            href="/order"
            className="comfort-target inline-flex h-9 items-center justify-center whitespace-nowrap shrink-0 rounded-md bg-neutral-950 px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
          >
            Mulai Pesan
          </AppLink>
        </div>
      </div>
    </header>
  );
}
