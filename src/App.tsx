/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppProvider, AppLink, useApp } from './lib/router';
import { ToastProvider } from './components/ui/Toast';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { MotionEffects } from './components/ui/MotionEffects';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { HomePage } from './pages/customer/HomePage';
import { CatalogPage } from './pages/customer/CatalogPage';
import { CalculatorPage } from './pages/customer/CalculatorPage';
import { OrderPage } from './pages/customer/OrderPage';
import { TrackPage } from './pages/customer/TrackPage';
import { NotaPage } from './pages/customer/NotaPage';
import { PortalPage } from './pages/customer/PortalPage';
import { FaqPage } from './pages/customer/FaqPage';
import { ReviewsPage } from './pages/customer/ReviewsPage';
import { DownloadPage } from './pages/customer/DownloadPage';
import { useOnlineStatus } from './lib/pwa';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminServicesPage } from './pages/admin/AdminServicesPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage';
import { AdminPromosPage } from './pages/admin/AdminPromosPage';
import { AdminReviewsPage } from './pages/admin/AdminReviewsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

function RouteSwitch() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;

  if (path === '/') return <HomePage />;
  if (path === '/katalog') return <CatalogPage />;
  if (path === '/kalkulator') return <CalculatorPage />;
  if (path === '/order') return <OrderPage />;
  if (path === '/lacak') return <TrackPage />;
  if (path.startsWith('/lacak/')) {
    const code = decodeURIComponent(path.slice('/lacak/'.length));
    return <TrackPage codeParam={code} />;
  }
  if (path.startsWith('/nota/')) {
    const code = decodeURIComponent(path.slice('/nota/'.length));
    return <NotaPage code={code} />;
  }
  if (path === '/masuk' || path === '/portal') return <PortalPage />;
  if (path === '/download' || path === '/aplikasi' || path === '/app') return <DownloadPage />;
  if (path === '/faq') return <FaqPage />;
  if (path === '/ulasan') return <ReviewsPage />;

  if (path === '/admin/login') return <AdminLoginPage />;
  if (path === '/admin') return <AdminOrdersPage />;
  if (path === '/admin/analitik') return <AdminAnalyticsPage />;
  if (path === '/admin/layanan') return <AdminServicesPage />;
  if (path === '/admin/pelanggan') return <AdminCustomersPage />;
  if (path === '/admin/pembayaran') return <AdminPaymentsPage />;
  if (path === '/admin/promo') return <AdminPromosPage />;
  if (path === '/admin/ulasan') return <AdminReviewsPage />;
  if (path === '/admin/pengaturan') return <AdminSettingsPage />;

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)] flex flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-xs text-[var(--text-muted)]">404</p>
      <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight">
        Halaman tidak ditemukan
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
        Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <AppLink
          href="/"
          className="inline-flex h-9 items-center rounded-md bg-neutral-950 dark:bg-white px-4 text-sm font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
        >
          Kembali ke Beranda
        </AppLink>
        <AppLink
          href="/katalog"
          className="inline-flex h-9 items-center rounded-md border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)] transition-colors"
        >
          Lihat Katalog
        </AppLink>
      </div>
    </div>
  );
}

function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="no-print fixed bottom-20 left-4 md:bottom-4 z-40 rounded-md border border-amber-500/40 bg-amber-500 px-3 py-1.5 font-mono text-xs font-medium text-neutral-950 shadow-lg"
    >
      Mode Offline — Menampilkan data tersimpan
    </div>
  );
}

function AppShell() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  const showMobileBottomNav =
    !rawPath.startsWith('/admin') && !rawPath.startsWith('/nota/');

  return (
    <>
      <MotionEffects />
      <RouteSwitch />
      <OfflineBanner />
      {showMobileBottomNav && <MobileBottomNav />}
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </AppProvider>
    </AppErrorBoundary>
  );
}
