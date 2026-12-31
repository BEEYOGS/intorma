import React from 'react';
import { createPortal } from 'react-dom';
import { Calculator, Home, LayoutGrid, PackageSearch, PlusSquare, type IconComponent } from '../ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';

interface MobileTab {
  href: string;
  label: string;
  icon: IconComponent;
  match: (path: string) => boolean;
  /** Opsional: dipakai bila label visualnya ambigu bagi pembaca layar. */
  ariaLabel?: string;
}

// Dianotasi eksplisit (bukan `as const`) agar `ariaLabel` opsional benar-benar
// terlihat oleh tipe: dengan `as const`, tipe union tiap entri tidak memuat
// kunci yang memang tidak ada di entri tersebut, dan tsc menolaknya.
const MOBILE_TABS: MobileTab[] = [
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
    // Label "Pesan" ambigu dengan halaman percakapan `/pesan`. Ikon PlusSquare
    // membuat maksudnya "buat pesanan baru", jadi nama aksesibelnya diperjelas.
    ariaLabel: 'Buat pesanan baru',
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
];

export function MobileBottomNav() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;

  return (
    typeof document !== 'undefined'
      ? createPortal(
          <nav
            aria-label="Navigasi bawah seluler"
            data-testid="mobile-bottom-nav"
            className="no-print fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[#080808]/95 backdrop-blur-xl md:hidden"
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
                    aria-label={tab.ariaLabel}
                    className="group relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150"
                  >
                    <span
                      className={
                        active
                          ? 'inline-flex h-7 w-9 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                          : 'inline-flex h-7 w-9 items-center justify-center rounded-[4px] text-[var(--v2-text-faint)] transition-colors group-hover:text-[var(--v2-text-base)]'
                      }
                    >
                      <Icon aria-hidden="true" className="size-[18px]" strokeWidth={active ? 2.1 : 1.7} />
                    </span>
                    <span
                      className={
                        active
                          ? 'text-[10px] font-semibold leading-none tracking-tight text-[var(--v2-text-base)]'
                          : 'text-[10px] font-medium leading-none tracking-tight text-[var(--v2-text-faint)]'
                      }
                    >
                      {tab.label}
                    </span>
                  </AppLink>
                );
              })}
            </div>
          </nav>,
          document.body,
        )
      : null
  );
}
