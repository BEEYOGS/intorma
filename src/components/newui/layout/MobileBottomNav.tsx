import React from 'react';
import { Calculator, Home, LayoutGrid, PackageSearch, PlusSquare } from 'lucide-react';
import { AppLink, useApp } from '../../../lib/newui/router';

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
      className="no-print fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-zinc-200 dark:border-zinc-800/90 bg-[#fafafa]/95 dark:bg-[#09090b]/95 backdrop-blur-md [transform:translateZ(0)] will-change-transform"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5 items-stretch">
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
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-7 rounded-full bg-[#0070f3] dark:bg-[#3291ff]"
                />
              )}
              <Icon
                aria-hidden="true"
                className="size-[20px] shrink-0"
                strokeWidth={active ? 2.2 : 1.75}
              />
              <span
                className={`whitespace-nowrap text-2xs leading-none tracking-tight ${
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

