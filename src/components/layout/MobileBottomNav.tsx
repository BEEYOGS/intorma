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
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/92 backdrop-blur-xl md:hidden [transform:translateZ(0)]"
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
              className="relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150"
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-6 rounded-full bg-[var(--text-primary)]"
                />
              )}
              <span
                className={
                  active
                    ? 'inline-flex size-7 items-center justify-center rounded-full bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    : 'inline-flex size-7 items-center justify-center text-[var(--text-muted)]'
                }
              >
                <Icon aria-hidden="true" className="size-[18px]" strokeWidth={active ? 2.1 : 1.7} />
              </span>
              <span
                className={
                  active
                    ? 'text-[10px] font-semibold leading-none tracking-tight text-[var(--text-primary)]'
                    : 'text-[10px] font-medium leading-none tracking-tight text-[var(--text-muted)]'
                }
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
