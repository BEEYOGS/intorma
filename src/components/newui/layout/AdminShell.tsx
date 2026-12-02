'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  ClipboardList,
  ExternalLink,
  Layers3,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquareQuote,
  Moon,
  Settings2,
  ShieldCheck,
  Sun,
  Tag,
  Terminal,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setAdminToken } from '../../../lib/newui/api';
import { BrandLogo } from '../ui/BrandLogo';

export type AdminNavKey =
  | 'orders'
  | 'analytics'
  | 'services'
  | 'customers'
  | 'payments'
  | 'promos'
  | 'reviews'
  | 'settings'
  | 'accounts'
  | 'audit'
  | 'notifications'
  | 'dev';

const ADMIN_NAV: Array<{
  key: AdminNavKey;
  href: string;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'orders', href: '/admin', label: 'Pesanan', group: 'Operasional', icon: ClipboardList },
  { key: 'payments', href: '/admin/pembayaran', label: 'Pembayaran', group: 'Operasional', icon: Wallet },
  { key: 'customers', href: '/admin/pelanggan', label: 'Pelanggan', group: 'Operasional', icon: UsersRound },
  { key: 'analytics', href: '/admin/analitik', label: 'Laporan & Analitik', group: 'Pertumbuhan', icon: BarChart3 },
  { key: 'promos', href: '/admin/promo', label: 'Promo', group: 'Pertumbuhan', icon: Tag },
  { key: 'reviews', href: '/admin/ulasan', label: 'Ulasan', group: 'Pertumbuhan', icon: MessageSquareQuote },
  { key: 'services', href: '/admin/layanan', label: 'Layanan & Harga', group: 'Pengelolaan', icon: Layers3 },
  { key: 'settings', href: '/admin/pengaturan', label: 'Pengaturan', group: 'Pengelolaan', icon: Settings2 },
  { key: 'accounts', href: '/admin/akun', label: 'Akun', group: 'Pengelolaan', icon: ShieldCheck },
  { key: 'audit', href: '/admin/audit', label: 'Audit', group: 'Operasional', icon: Activity },
  { key: 'notifications', href: '/admin/notifikasi', label: 'Notifikasi', group: 'Operasional', icon: MessageSquare },
  { key: 'dev', href: '/admin/dev', label: 'Dev Console', group: 'Operasional', icon: Terminal },
];

export function AdminShell({
  active,
  title,
  actions,
  children,
}: {
  active: AdminNavKey;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const check = () => setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    if (next === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    try { localStorage.setItem('intorma-theme', next); } catch {}
    setTheme(next);
  };

  const handleLogout = async () => {
    try {
      await api.adminLogout();
    } catch {}
    setAdminToken(null);
    router.push('/admin/login');
  };

  const groups = ['Operasional', 'Pertumbuhan', 'Pengelolaan'];

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link href="/admin" aria-label="in.torma admin console" className="inline-flex items-center">
            <BrandLogo className="h-5 w-auto" />
          </Link>
          <span className="font-mono text-2xs text-zinc-500">Console</span>
        </div>

        <nav aria-label="Navigasi admin" className="space-y-5">
          {groups.map((group) => (
            <div key={group} className="space-y-1">
              <p className="px-2.5 text-2xs font-medium text-zinc-500">{group}</p>
              {ADMIN_NAV.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = item.key === active;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-1 border-t border-zinc-200 dark:border-zinc-800 pt-4">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          <span>{theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}</span>
        </button>
        <Link
          href="/"
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100"
        >
          <ExternalLink className="size-4" />
          <span>Lihat Toko</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
        >
          <LogOut className="size-4" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0c0c0e] sticky top-0 h-dvh overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#0c0c0e] border-r border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu admin"
              className="absolute right-3 top-3 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="size-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 bg-[#fafafa]/90 dark:bg-[#09090b]/90 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi admin"
              className="lg:hidden inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              <Menu className="size-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500 hidden sm:inline">Admin</span>
              <span className="text-zinc-400 hidden sm:inline">/</span>
              <h1 className="font-semibold truncate text-zinc-950 dark:text-zinc-50">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">{actions}</div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:pb-8 sm:px-6 lg:px-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Persistent Mobile Bottom Navigation Bar for Admin Console */}
      <nav
        aria-label="Navigasi bawah admin seluler"
        data-testid="admin-mobile-bottom-nav"
        className="no-print fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t border-zinc-200 dark:border-zinc-800/90 bg-[#fafafa]/95 dark:bg-[#09090b]/95 backdrop-blur-md [transform:translateZ(0)] will-change-transform"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5 items-stretch">
          {(
            [
              { key: 'orders', href: '/admin', label: 'Pesanan', icon: ClipboardList },
              { key: 'payments', href: '/admin/pembayaran', label: 'Bayar', icon: Wallet },
              { key: 'services', href: '/admin/layanan', label: 'Layanan', icon: Layers3 },
              { key: 'analytics', href: '/admin/analitik', label: 'Analitik', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#0070f3] dark:text-[#3291ff]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-7 rounded-full bg-[#0070f3] dark:bg-[#3291ff]"
                  />
                )}
                <Icon
                  aria-hidden="true"
                  className="size-[20px] shrink-0"
                  strokeWidth={isActive ? 2.2 : 1.75}
                />
                <span
                  className={`whitespace-nowrap text-2xs leading-none tracking-tight ${
                    isActive ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Menu admin lainnya"
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 cursor-pointer ${
              active === 'customers' || active === 'promos' || active === 'reviews' || active === 'settings' || active === 'accounts' || active === 'audit' || active === 'notifications' || active === 'dev'
                ? 'text-[#0070f3] dark:text-[#3291ff]'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            {(active === 'customers' || active === 'promos' || active === 'reviews' || active === 'settings' || active === 'accounts' || active === 'audit' || active === 'notifications' || active === 'dev') && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-0.5 w-7 rounded-full bg-[#0070f3] dark:bg-[#3291ff]"
              />
            )}
            <Menu aria-hidden="true" className="size-[20px] shrink-0" strokeWidth={1.85} />
            <span className="whitespace-nowrap text-2xs font-medium leading-none tracking-tight">
              Menu
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

