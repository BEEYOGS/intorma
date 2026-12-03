import React from 'react';
import { Calculator, Home, LayoutGrid, PackageSearch, PlusSquare } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';

const MOBILE_TABS = [
  {
    href: '/',
    label: 'Beranda',
    icon: Home,
    match: (path: string) => path === '/',
  },
  {
    href: '/katalog',
    label: 'Katalog',
    icon: LayoutGrid,
    match: (path: string) => path === '/katalog' || path.startsWith('/katalog/'),
  },
  {
    href: '/order',
    label: 'Pesan',
    icon: PlusSquare,
    match: (path: string) => path === '/order' || path.startsWith('/order/'),
  },
  {
    href: '/kalkulator',
    label: 'Hitung',
    icon: Calculator,
    match: (path: string) => path === '/kalkulator',
  },
  {
    href: '/lacak',
    label: 'Lacak',
    icon: PackageSearch,
    match: (path: string) => path === '/lacak' || path.startsWith('/lacak/'),
  },
] as const;

export function MobileBottomNav() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;

  return (
    <nav
      aria-label="Navigasi bawah seluler"
      data-testid="mobile-bottom-nav"
      className="no-print fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-[var(--border)] bg-white/92 dark:bg-black/92 backdrop-blur-xl [transform:translateZ(0)] will-change-transform"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto grid h-[56px] max-w-lg grid-cols-5 items-stretch">
        {MOBILE_TABS.map((tab) => {
          const active = tab.match(path);
          const Icon = tab.icon;
          return (
            <AppLink
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 ${
                active
                  ? 'text-[#0070f3] dark:text-[#3291ff]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-7 bg-[#0070f3] dark:bg-[#3291ff]"
                />
              )}
              <Icon
                aria-hidden="true"
                className="size-[19px] shrink-0"
                strokeWidth={active ? 2.2 : 1.75}
              />
              <span
                className={`whitespace-nowrap text-[11px] leading-none tracking-tight ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </AppLink>
          );
        })}
      </div>
    </nav>
  );
}
