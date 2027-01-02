/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy } from 'react';
import { AppProvider, AppLink, useApp } from './lib/router';
import { ToastProvider } from './components/ui/Toast';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { ScrollToTopButton } from './components/ui/ScrollToTopButton';
import { HomePage } from './pages/customer/HomePage';
import { useOnlineStatus } from './lib/pwa';
import { useRouteMeta } from './lib/seo';
import { canRoleUseCreativeTools, getEffectiveWorkspaceRole } from './lib/workspace-session';

// Efek gerak dimuat belakangan (enhancement) agar gsap tidak masuk bundel awal.
const MotionEffects = lazy(() =>
  import('./components/ui/MotionEffects').then((m) => ({ default: m.MotionEffects })),
);

// Halaman selain beranda dimuat sesuai rute agar bundel awal tetap ringan.
const CatalogPage = lazy(() =>
  import('./pages/customer/CatalogPage').then((m) => ({ default: m.CatalogPage })),
);
const CalculatorPage = lazy(() =>
  import('./pages/customer/CalculatorPage').then((m) => ({ default: m.CalculatorPage })),
);
const OrderPage = lazy(() =>
  import('./pages/customer/OrderPage').then((m) => ({ default: m.OrderPage })),
);
const TrackPage = lazy(() =>
  import('./pages/customer/TrackPage').then((m) => ({ default: m.TrackPage })),
);
const PublicTrackTokenPage = lazy(() =>
  import('./pages/customer/PublicTrackTokenPage').then((m) => ({ default: m.PublicTrackTokenPage })),
);
const PublicApprovalPage = lazy(() =>
  import('./pages/customer/PublicApprovalPage').then((m) => ({ default: m.PublicApprovalPage })),
);
const NotaPage = lazy(() =>
  import('./pages/customer/NotaPage').then((m) => ({ default: m.NotaPage })),
);
const PortalPage = lazy(() =>
  import('./pages/customer/PortalPage').then((m) => ({ default: m.PortalPage })),
);
const FaqPage = lazy(() =>
  import('./pages/customer/FaqPage').then((m) => ({ default: m.FaqPage })),
);
const AdminInboxPage = lazy(() =>
  import('./pages/admin/AdminInboxPage').then((m) => ({ default: m.AdminInboxPage })),
);
const ReviewsPage = lazy(() =>
  import('./pages/customer/ReviewsPage').then((m) => ({ default: m.ReviewsPage })),
);
const FavoritesPage = lazy(() =>
  import('./pages/customer/FavoritesPage').then((m) => ({ default: m.FavoritesPage })),
);
const DownloadPage = lazy(() =>
  import('./pages/customer/DownloadPage').then((m) => ({ default: m.DownloadPage })),
);
const ChatPage = lazy(() =>
  import('./pages/customer/ChatPage').then((m) => ({ default: m.ChatPage })),
);
const NotificationsPage = lazy(() =>
  import('./pages/customer/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const AlatPage = lazy(() =>
  import('./pages/customer/AlatPage').then((m) => ({ default: m.AlatPage })),
);
const PaketPage = lazy(() =>
  import('./pages/customer/PaketPage').then((m) => ({ default: m.PaketPage })),
);
const BandingkanPaketPage = lazy(() =>
  import('./pages/customer/BandingkanPaketPage').then((m) => ({ default: m.BandingkanPaketPage })),
);
const EstimasiKilatPage = lazy(() =>
  import('./pages/customer/EstimasiKilatPage').then((m) => ({ default: m.EstimasiKilatPage })),
);
const PreflightPage = lazy(() =>
  import('./pages/customer/PreflightPage').then((m) => ({ default: m.PreflightPage })),
);
const UkuranPage = lazy(() =>
  import('./pages/customer/UkuranPage').then((m) => ({ default: m.UkuranPage })),
);
const PanduanDesainPage = lazy(() =>
  import('./pages/customer/PanduanDesainPage').then((m) => ({ default: m.PanduanDesainPage })),
);
const PromoMusimanPage = lazy(() =>
  import('./pages/customer/PromoMusimanPage').then((m) => ({ default: m.PromoMusimanPage })),
);
const RekomendasiPage = lazy(() =>
  import('./pages/customer/RekomendasiPage').then((m) => ({ default: m.RekomendasiPage })),
);
const MerchPage = lazy(() =>
  import('./pages/customer/MerchPage').then((m) => ({ default: m.MerchPage })),
);
const NotaNcrPage = lazy(() =>
  import('./pages/customer/NotaNcrPage').then((m) => ({ default: m.NotaNcrPage })),
);
const PajakPage = lazy(() =>
  import('./pages/customer/PajakPage').then((m) => ({ default: m.PajakPage })),
);
const LoyalitasPage = lazy(() =>
  import('./pages/customer/LoyalitasPage').then((m) => ({ default: m.LoyalitasPage })),
);
const JamBukaPage = lazy(() =>
  import('./pages/customer/JamBukaPage').then((m) => ({ default: m.JamBukaPage })),
);
const PenawaranPage = lazy(() =>
  import('./pages/customer/PenawaranPage').then((m) => ({ default: m.PenawaranPage })),
);
const PenawaranCepatPage = lazy(() =>
  import('./pages/customer/PenawaranCepatPage').then((m) => ({ default: m.PenawaranCepatPage })),
);
const JadwalAmbilPage = lazy(() =>
  import('./pages/customer/JadwalAmbilPage').then((m) => ({ default: m.JadwalAmbilPage })),
);
const ReferralPage = lazy(() =>
  import('./pages/customer/ReferralPage').then((m) => ({ default: m.ReferralPage })),
);
// Varian desain beranda: dimuat hanya saat rute /varian dibuka.
const HomeVariantA = lazy(() =>
  import('./pages/customer/HomeVariants').then((m) => ({ default: m.HomeVariantA })),
);
const HomeVariantB = lazy(() =>
  import('./pages/customer/HomeVariants').then((m) => ({ default: m.HomeVariantB })),
);
const HomeVariantC = lazy(() =>
  import('./pages/customer/HomeVariants').then((m) => ({ default: m.HomeVariantC })),
);
const VariantIndex = lazy(() =>
  import('./pages/customer/VariantIndex').then((m) => ({ default: m.VariantIndex })),
);
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const WorkspaceSelectorPage = lazy(() =>
  import('./pages/WorkspaceSelectorPage').then((m) => ({ default: m.WorkspaceSelectorPage })),
);
const AdminOwnerPage = lazy(() =>
  import('./pages/admin/AdminOwnerPage').then((m) => ({ default: m.AdminOwnerPage })),
);
const AdminStudioPage = lazy(() =>
  import('./pages/admin/AdminStudioPage').then((m) => ({ default: m.AdminStudioPage })),
);
const AdminCoreEnginePage = lazy(() =>
  import('./pages/admin/AdminCoreEnginePage').then((m) => ({ default: m.AdminCoreEnginePage })),
);
const AdminFieldPage = lazy(() =>
  import('./pages/admin/AdminFieldPage').then((m) => ({ default: m.AdminFieldPage })),
);
const AdminDesignToolsPage = lazy(() =>
  import('./pages/admin/AdminDesignToolsPage').then((m) => ({ default: m.AdminDesignToolsPage })),
);
const AdminStickerToolPage = lazy(() =>
  import('./pages/admin/AdminStickerToolPage').then((m) => ({ default: m.AdminStickerToolPage })),
);
const AdminBatchGeneratorPage = lazy(() =>
  import('./pages/admin/AdminBatchGeneratorPage').then((m) => ({ default: m.AdminBatchGeneratorPage })),
);
const AdminImageToolPage = lazy(() =>
  import('./pages/admin/AdminImageToolPage').then((m) => ({ default: m.AdminImageToolPage })),
);

const AdminQrBarcodePage = lazy(() =>
  import('./pages/admin/AdminQrBarcodePage').then((m) => ({ default: m.AdminQrBarcodePage })),
);
const AdminDataConvertPage = lazy(() =>
  import('./pages/admin/AdminDataConvertPage').then((m) => ({ default: m.AdminDataConvertPage })),
);
const AdminPhysicsPage = lazy(() =>
  import('./pages/admin/AdminPhysicsPage').then((m) => ({ default: m.AdminPhysicsPage })),
);
const AdminSystemPage = lazy(() =>
  import('./pages/admin/AdminSystemPage').then((m) => ({ default: m.AdminSystemPage })),
);
const AdminIntegrationsPage = lazy(() =>
  import('./pages/admin/AdminIntegrationsPage').then((m) => ({ default: m.AdminIntegrationsPage })),
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminCalendarPage = lazy(() =>
  import('./pages/admin/AdminCalendarPage').then((m) => ({ default: m.AdminCalendarPage })),
);
const AdminAnalyticsPage = lazy(() =>
  import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage })),
);
const AdminServicesPage = lazy(() =>
  import('./pages/admin/AdminServicesPage').then((m) => ({ default: m.AdminServicesPage })),
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage })),
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminPaymentsPage').then((m) => ({ default: m.AdminPaymentsPage })),
);
const AdminInventoryPage = lazy(() =>
  import('./pages/admin/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage })),
);
const AdminVendorsPage = lazy(() =>
  import('./pages/admin/AdminVendorsPage').then((m) => ({ default: m.AdminVendorsPage })),
);
const AdminProcurementPage = lazy(() =>
  import('./pages/admin/AdminProcurementPage').then((m) => ({ default: m.AdminProcurementPage })),
);
const AdminPromosPage = lazy(() =>
  import('./pages/admin/AdminPromosPage').then((m) => ({ default: m.AdminPromosPage })),
);
const AdminReviewsPage = lazy(() =>
  import('./pages/admin/AdminReviewsPage').then((m) => ({ default: m.AdminReviewsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminControlCenterPage = lazy(() =>
  import('./pages/admin/AdminControlCenterPage').then((m) => ({ default: m.AdminControlCenterPage })),
);
const AdminHrPage = lazy(() =>
  import('./pages/admin/AdminHrPage').then((m) => ({ default: m.AdminHrPage })),
);
const AdminAbsenPage = lazy(() =>
  import('./pages/admin/AdminAbsenPage').then((m) => ({ default: m.AdminAbsenPage })),
);
const AdminReceivablesPage = lazy(() =>
  import('./pages/admin/AdminReceivablesPage').then((m) => ({ default: m.AdminReceivablesPage })),
);
const AdminIncidentsPage = lazy(() =>
  import('./pages/admin/AdminIncidentsPage').then((m) => ({ default: m.AdminIncidentsPage })),
);
const AdminOpsExtPage = lazy(() =>
  import('./pages/admin/AdminOpsExtPage').then((m) => ({ default: m.AdminOpsExtPage })),
);
const AdminV4MetaPage = lazy(() =>
  import('./pages/admin/AdminV4MetaPage').then((m) => ({ default: m.AdminV4MetaPage })),
);
const AdminChatPage = lazy(() =>
  import('./pages/admin/AdminChatPage').then((m) => ({ default: m.AdminChatPage })),
);
const AdminNotificationsPage = lazy(() =>
  import('./pages/admin/AdminNotificationsPage').then((m) => ({ default: m.AdminNotificationsPage })),
);
const AdminKasirPage = lazy(() =>
  import('./pages/admin/AdminKasirPage').then((m) => ({ default: m.AdminKasirPage })),
);
const AdminHppPage = lazy(() =>
  import('./pages/admin/AdminHppPage').then((m) => ({ default: m.AdminHppPage })),
);
const AdminGrosirPage = lazy(() =>
  import('./pages/admin/AdminGrosirPage').then((m) => ({ default: m.AdminGrosirPage })),
);
const AdminImposisiPage = lazy(() =>
  import('./pages/admin/AdminImposisiPage').then((m) => ({ default: m.AdminImposisiPage })),
);
const AdminSablonUvPage = lazy(() =>
  import('./pages/admin/AdminSablonUvPage').then((m) => ({ default: m.AdminSablonUvPage })),
);
const AdminSignageProPage = lazy(() =>
  import('./pages/admin/AdminSignageProPage').then((m) => ({ default: m.AdminSignageProPage })),
);
const AdminMilestone200Page = lazy(() =>
  import('./pages/admin/AdminMilestone200Page').then((m) => ({ default: m.AdminMilestone200Page })),
);
const AdminAutopilotPage = lazy(() =>
  import('./pages/admin/AdminAutopilotPage').then((m) => ({ default: m.AdminAutopilotPage })),
);
const AdminEnginePage = lazy(() =>
  import('./pages/admin/AdminEnginePage').then((m) => ({ default: m.AdminEnginePage })),
);
const AdminKeuanganPage = lazy(() =>
  import('./pages/admin/AdminKeuanganPage').then((m) => ({ default: m.AdminKeuanganPage })),
);
const AdminTargetPage = lazy(() =>
  import('./pages/admin/AdminTargetPage').then((m) => ({ default: m.AdminTargetPage })),
);
const AdminKalkulatorTeknisPage = lazy(() =>
  import('./pages/admin/AdminKalkulatorTeknisPage').then((m) => ({ default: m.AdminKalkulatorTeknisPage })),
);
const AdminKatalogCetakPage = lazy(() =>
  import('./pages/admin/AdminKatalogCetakPage').then((m) => ({ default: m.AdminKatalogCetakPage })),
);
const AdminKertasPage = lazy(() =>
  import('./pages/admin/AdminKertasPage').then((m) => ({ default: m.AdminKertasPage })),
);
const AdminMesinPage = lazy(() =>
  import('./pages/admin/AdminMesinPage').then((m) => ({ default: m.AdminMesinPage })),
);
const AdminPlotterPage = lazy(() =>
  import('./pages/admin/AdminPlotterPage').then((m) => ({ default: m.AdminPlotterPage })),
);
const AdminShiftPage = lazy(() =>
  import('./pages/admin/AdminShiftPage').then((m) => ({ default: m.AdminShiftPage })),
);
const AdminTemplateWaPage = lazy(() =>
  import('./pages/admin/AdminTemplateWaPage').then((m) => ({ default: m.AdminTemplateWaPage })),
);
const AdminWaParserPage = lazy(() =>
  import('./pages/admin/AdminWaParserPage').then((m) => ({ default: m.AdminWaParserPage })),
);
const AdminDeadlinePage = lazy(() =>
  import('./pages/admin/AdminDeadlinePage').then((m) => ({ default: m.AdminDeadlinePage })),
);
const AdminWaBroadcastPage = lazy(() =>
  import('./pages/admin/AdminWaBroadcastPage').then((m) => ({ default: m.AdminWaBroadcastPage })),
);
const AdminWaInboxPage = lazy(() =>
  import('./pages/admin/AdminWaInboxPage').then((m) => ({ default: m.AdminWaInboxPage })),
);

function CreativeToolGuard({ children }: { children: React.ReactNode }) {
  const role = getEffectiveWorkspaceRole();
  if (canRoleUseCreativeTools(role)) return <>{children}</>;
  return (
    <div className="min-h-dvh bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] flex items-center justify-center px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--v2-text-muted)]">Akses ditolak</p>
        <h1 className="mt-3 text-2xl font-semibold">Workspace ini tidak memiliki akses tools kreatif</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--v2-text-muted)]">
          Tools desain hanya tersedia untuk Owner / Desainer. Ganti workspace atau hubungi owner untuk izin.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <AppLink href="/workspace" className="inline-flex h-10 items-center rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-sm font-medium text-[var(--v2-text-inverse)]">
            Pilih workspace
          </AppLink>
          <AppLink href="/admin" className="inline-flex h-10 items-center rounded-md border border-[var(--v2-border-base)] px-4 text-sm font-medium text-[var(--v2-text-base)]">
            Kembali
          </AppLink>
        </div>
      </div>
    </div>
  );
}

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60dvh] items-center justify-center bg-[var(--v2-bg-base)]"
    >
      <div className="space-y-3 px-6 text-center">
        <p className="font-mono text-xs text-[var(--v2-text-muted)]">Memuat halaman…</p>
        <div className="mx-auto h-2 w-40 animate-pulse rounded-full bg-[var(--v2-border-base)]" />
      </div>
    </div>
  );
}

function RouteSwitch() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
  const view = location.search ? new URLSearchParams(location.search).get('view') : null;

  if (path === '/') return <HomePage />;
  /*
   * Rute eksperimen varian beranda hanya diaktifkan pada mode development
   * agar tidak terekspos publik (iframe-nya diblokir oleh CSP produksi).
   */
  if (import.meta.env.DEV) {
    if (path === '/varian/a') return <HomeVariantA />;
    if (path === '/varian/b') return <HomeVariantB />;
    if (path === '/varian/c') return <HomeVariantC />;
    if (path === '/varian') return <VariantIndex />;
  }
  if (path === '/katalog') return <CatalogPage />;
  if (path === '/kalkulator') return <CalculatorPage />;
  if (path === '/order') return <OrderPage />;
  if (path === '/lacak') return <TrackPage />;
  if (path.startsWith('/lacak/')) {
    const code = decodeURIComponent(path.slice('/lacak/'.length));
    return <TrackPage codeParam={code} />;
  }
  if (path.startsWith('/track/')) {
    const token = decodeURIComponent(path.slice('/track/'.length));
    return <PublicTrackTokenPage token={token} />;
  }
  if (path.startsWith('/acc/')) {
    const token = decodeURIComponent(path.slice('/acc/'.length));
    return <PublicApprovalPage token={token} />;
  }
  if (path.startsWith('/nota/')) {
    const code = decodeURIComponent(path.slice('/nota/'.length));
    return <NotaPage code={code} />;
  }
  if (path === '/masuk' || path === '/portal') return <PortalPage />;
  if (path === '/chat') return <ChatPage />;
  if (path.startsWith('/chat/')) {
    const conversationId = decodeURIComponent(path.slice('/chat/'.length));
    return <ChatPage conversationId={conversationId} />;
  }
  if (path === '/notifikasi') return <NotificationsPage />;
  if (path === '/download' || path === '/aplikasi' || path === '/app') return <DownloadPage />;
  if (path === '/pesan') return <ChatPage />;
  if (path === '/faq') return <FaqPage />;
  if (path === '/ulasan') return <ReviewsPage />;
  if (path === '/favorit') return <FavoritesPage />;
  if (path === '/alat') return <AlatPage />;
  if (path === '/paket') return <PaketPage />;
  if (path === '/bandingkan-paket') return <BandingkanPaketPage />;
  if (path === '/estimasi-kilat') return <EstimasiKilatPage />;
  if (path === '/preflight') return <PreflightPage />;
  if (path === '/ukuran') return <UkuranPage />;
  if (path === '/panduan-desain') return <PanduanDesainPage />;
  if (path === '/promo-musiman') return <PromoMusimanPage />;
  if (path === '/rekomendasi') return <RekomendasiPage />;
  if (path === '/merch') return <MerchPage />;
  if (path === '/nota-ncr') return <NotaNcrPage />;
  if (path === '/pajak') return <PajakPage />;
  if (path === '/loyalitas') return <LoyalitasPage />;
  if (path === '/jam-buka') return <JamBukaPage />;
  if (path === '/penawaran') return <PenawaranPage />;
  if (path === '/penawaran-cepat') return <PenawaranCepatPage />;
  if (path === '/jadwal-ambil') return <JadwalAmbilPage />;
  if (path === '/referral') return <ReferralPage />;

  if (path === '/admin/login') return <AdminLoginPage />;
  if (path === '/workspace') return <WorkspaceSelectorPage />;
  if (path === '/admin' || path === '/admin/pesanan') return <AdminOrdersPage />;
  // Satu URL untuk dua tampilan kotak masuk: daftar lintas-pesanan (/api/inbox)
  // dan percakapan penuh (/api/chat). `?view=inbox` memilih yang pertama.
  if (path === '/admin/pesan') {
    return view === 'inbox' ? <AdminInboxPage /> : <AdminChatPage />;
  }
  if (path === '/admin/pemilik') return <AdminOwnerPage />;
  if (path === '/admin/studio') return <AdminStudioPage />;
  if (path === '/admin/core-engine') return <CreativeToolGuard><AdminCoreEnginePage /></CreativeToolGuard>;
  if (path === '/admin/lapangan') return <AdminFieldPage />;
  if (path === '/admin/tools') return <CreativeToolGuard><AdminDesignToolsPage /></CreativeToolGuard>;
  if (path === '/admin/stiker') return <CreativeToolGuard><AdminStickerToolPage /></CreativeToolGuard>;
  if (path === '/admin/batch') return <CreativeToolGuard><AdminBatchGeneratorPage /></CreativeToolGuard>;
  if (path === '/admin/gambar') return <CreativeToolGuard><AdminImageToolPage /></CreativeToolGuard>;
  if (path === '/admin/qr') return <CreativeToolGuard><AdminQrBarcodePage /></CreativeToolGuard>;
  if (path === '/admin/konversi-data') return <CreativeToolGuard><AdminDataConvertPage /></CreativeToolGuard>;
  if (path === '/admin/konversi') return <CreativeToolGuard><AdminDataConvertPage /></CreativeToolGuard>;
  if (path === '/admin/fisika') return <CreativeToolGuard><AdminPhysicsPage /></CreativeToolGuard>;
  if (path === '/admin/integrations' || path === '/admin/integrasi') return <AdminIntegrationsPage />;
  if (path === '/admin/sistem') return <AdminSystemPage />;
  if (path === '/admin/kalender') return <AdminCalendarPage />;
  if (path === '/admin/analitik') return <AdminAnalyticsPage />;
  if (path === '/admin/layanan') return <AdminServicesPage />;
  if (path === '/admin/pelanggan') return <AdminCustomersPage />;
  if (path === '/admin/pembayaran') return <AdminPaymentsPage />;
  if (path === '/admin/inventaris') return <AdminInventoryPage />;
  if (path === '/admin/vendor') return <AdminVendorsPage />;
  if (path === '/admin/pengadaan') return <AdminProcurementPage />;
  if (path === '/admin/promo') return <AdminPromosPage />;
  if (path === '/admin/ulasan') return <AdminReviewsPage />;
  if (path === '/admin/pengaturan') return <AdminSettingsPage />;
  if (path === '/admin/pengaturan/control-center') return <AdminControlCenterPage />;
  if (path === '/admin/hr') return <AdminHrPage />;
  if (path === '/admin/absen') return <AdminAbsenPage />;
  if (path === '/admin/penagihan') return <AdminReceivablesPage />;
  if (path === '/admin/insiden') return <AdminIncidentsPage />;
  if (path === '/admin/aset-training') return <AdminOpsExtPage />;
  if (path === '/admin/rules-spk') return <AdminV4MetaPage />;
  if (path === '/admin/kasir') return <AdminKasirPage />;
  if (path === '/admin/hpp') return <AdminHppPage />;
  if (path === '/admin/grosir') return <AdminGrosirPage />;
  if (path === '/admin/imposisi') return <AdminImposisiPage />;
  if (path === '/admin/sablon-uv') return <AdminSablonUvPage />;
  if (path === '/admin/signage-pro') return <AdminSignageProPage />;
  if (path === '/admin/milestone-200') return <AdminMilestone200Page />;
  if (path === '/admin/autopilot') return <AdminAutopilotPage />;
  if (path === '/admin/engine') return <AdminEnginePage />;
  if (path === '/admin/keuangan') return <AdminKeuanganPage />;
  if (path === '/admin/target') return <AdminTargetPage />;
  if (path === '/admin/kalkulator-teknis') return <AdminKalkulatorTeknisPage />;
  if (path === '/admin/katalog-cetak') return <AdminKatalogCetakPage />;
  if (path === '/admin/kertas') return <AdminKertasPage />;
  if (path === '/admin/mesin') return <AdminMesinPage />;
  if (path === '/admin/plotter') return <AdminPlotterPage />;
  if (path === '/admin/shift') return <AdminShiftPage />;
  if (path === '/admin/template-wa') return <AdminTemplateWaPage />;
  if (path === '/admin/wa-parser') return <AdminWaParserPage />;
  if (path === '/admin/deadline') return <AdminDeadlinePage />;
  if (path === '/admin/wa-broadcast') return <AdminWaBroadcastPage />;
  if (path === '/admin/wa-inbox') return <AdminWaInboxPage />;
  if (path === '/admin/notifikasi') return <AdminNotificationsPage />;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[var(--v2-bg-base)] px-6 text-center text-[var(--v2-text-base)]">
      <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="surface-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="relative flex flex-col items-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--v2-text-muted)]">
          Error 404
        </p>
        <p
          aria-hidden="true"
          className="text-gradient-brand mt-3 font-display text-[clamp(4rem,15vw,7rem)] font-bold leading-none tracking-[-0.06em]"
        >
          404
        </p>
        <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--v2-text-muted)]">
          Alamat yang Anda buka tidak tersedia atau sudah dipindahkan. Coba mulai dari beranda atau
          telusuri katalog layanan kami.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <AppLink href="/" className="btn btn-primary">
            Kembali ke beranda
          </AppLink>
          <AppLink href="/katalog" className="btn btn-outline">
            Lihat katalog
          </AppLink>
        </div>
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
      className="no-print fixed bottom-20 left-4 md:bottom-4 z-40 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--v2-text-inverse)] shadow-[var(--v2-elevation-raised)]"
    >
      Mode Offline — Menampilkan data tersimpan
    </div>
  );
}

function AppShell() {
  const { location } = useApp();
  const rawPath = location.pathname || '/';
  // Halaman percakapan memakai composer menempel di bawah; navigasi bawah
  // disembunyikan agar tidak menutupi kolom tulis dan tombol kirim.
  //
  // `/pesan` adalah URL KEDUA halaman percakapan pelanggan (lihat RouteSwitch:
  // `path === '/pesan'` juga me-render ChatPage). Sebelumnya hanya `/chat` yang
  // diperiksa, sehingga di `/pesan` navigasi bawah tetap tampil dan menutupi
  // composer + tombol kirim — sudah dibuktikan lewat render 390px: tombol kirim
  // (y=804..848) tertimpa nav (y=783..844). Daftar path di sini harus mengikuti
  // setiap halaman yang memakai composer menempel.
  const showMobileBottomNav =
    !rawPath.startsWith('/admin') &&
    !rawPath.startsWith('/nota/') &&
    !rawPath.startsWith('/chat') &&
    !(rawPath === '/pesan' || rawPath.startsWith('/pesan/'));

  useRouteMeta(location.pathname || '/');

  return (
    <>
      <Suspense fallback={null}>
        <MotionEffects />
      </Suspense>
      <Suspense fallback={<RouteFallback />}>
        <div key={rawPath} className="route-enter">
          <RouteSwitch />
        </div>
      </Suspense>
      <OfflineBanner />
      {showMobileBottomNav && <ScrollToTopButton />}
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
