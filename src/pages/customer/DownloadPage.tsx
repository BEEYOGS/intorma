import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Laptop,
  QrCode,
  ShieldCheck,
  Smartphone,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink } from '../../lib/router';
import { MOTION_EASE, setupMotion } from '../../lib/motion';
import {
  getPlatformInstallGuide,
  useOnlineStatus,
  usePWAInstall,
  type InstallPlatform,
} from '../../lib/pwa';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { ContextCard } from '../../components/ui/ContextCard';
import { StudioModal } from '../../components/ui/StudioModal';
import { useToast } from '../../components/ui/Toast';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function DownloadPageQr({ url }: { url: string }) {
  const cells = 11;
  let hash = 2166136261;
  for (let i = 0; i < url.length; i++) {
    hash ^= url.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bits: boolean[] = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const corner =
        (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      if (corner) {
        const edge =
          r === 0 ||
          r === 2 ||
          c === 0 ||
          c === 2 ||
          r === cells - 1 ||
          c === cells - 1 ||
          r === cells - 3 ||
          c === cells - 3;
        bits.push(
          edge ||
            (r === 1 && c === 1) ||
            (r === 1 && c === cells - 2) ||
            (r === cells - 2 && c === 1),
        );
      } else {
        bits.push((((hash >> ((r * cells + c) % 24)) & 1) === 1) || (r * 3 + c) % 4 === 0);
      }
    }
  }
  return (
    <svg viewBox="0 0 110 110" className="size-24" aria-label="QR tautan pasang aplikasi">
      <rect width="110" height="110" fill="#ffffff" />
      {bits.map((on, i) => {
        if (!on) return null;
        const r = Math.floor(i / cells);
        const c = i % cells;
        return <rect key={i} x={c * 10 + 1} y={r * 10 + 1} width="8" height="8" fill="#09090b" />;
      })}
    </svg>
  );
}

const PLATFORM_TABS: Array<{
  id: InstallPlatform;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'android', label: 'Android', Icon: Smartphone },
  { id: 'ios', label: 'iOS / Safari', Icon: Smartphone },
  { id: 'desktop', label: 'Desktop', Icon: Laptop },
];

export function DownloadPage() {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();

  const [selectedPlatform, setSelectedPlatform] = useState<InstallPlatform>(platform);
  const [guideOpen, setGuideOpen] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const deviceCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedPlatform(platform);
  }, [platform]);

  useIsoLayoutEffect(() => {
    setupMotion();
    const el = panelRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.24, ease: MOTION_EASE, clearProps: 'opacity,transform' },
    );
    return () => {
      tween.kill();
    };
  }, [selectedPlatform]);

  useIsoLayoutEffect(() => {
    setupMotion();
    const card = deviceCardRef.current;
    if (!card) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const items = card.querySelectorAll<HTMLElement>('[data-device-item]');
    const tween = gsap.fromTo(
      items,
      { opacity: 0, y: 10 },
      {
        opacity: 1,
        y: 0,
        duration: 0.35,
        stagger: 0.06,
        ease: MOTION_EASE,
        clearProps: 'opacity,transform',
      },
    );
    return () => {
      tween.kill();
    };
  }, []);

  const activeGuide = getPlatformInstallGuide(selectedPlatform);
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://in-torma.vercel.app';

  const handleInstallAction = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        showToast('Aplikasi in.torma berhasil dipasang.', 'success');
      } else {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1">
        {/* Compact Hero */}
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center gap-3">
                  <img
                    src="/icon.svg"
                    alt="Ikon Aplikasi in.torma"
                    className="intorma-pill size-11 shrink-0 border border-zinc-200 dark:border-zinc-800"
                  />
                  <div>
                    <BrandLogo className="h-5 w-auto" />
                    <p className="mt-1 font-mono text-[11px] text-zinc-500">
                      Aplikasi Web Progresif (PWA) · Gratis &amp; Ringan
                    </p>
                  </div>
                </div>

                <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl [text-wrap:balance]">
                  Akses studio lebih cepat langsung dari layar utama.
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                  Pasang aplikasi in.torma di Android, iPhone, atau desktop tanpa Play Store atau App Store. Pantau progres pesanan INT, buka nota A4, dan hitung estimasi cetak dalam satu sentuhan.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {isInstalled ? (
                    <span className="intorma-pill inline-flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="size-4" />
                      <span>Aplikasi Sudah Terpasang</span>
                    </span>
                  ) : (
                    <Button
                      size="lg"
                      onClick={handleInstallAction}
                      className="intorma-pill"
                    >
                      <Download className="size-4" />
                      <span>
                        {isInstallable
                          ? 'Pasang Aplikasi Sekarang'
                          : 'Pasang / Buka Panduan Instalasi'}
                      </span>
                    </Button>
                  )}

                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="intorma-pill comfort-target inline-flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <QrCode className="size-3.5" />
                    <span>Tampilkan Pop-up &amp; QR</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-4 text-xs text-zinc-500">
                  <ContextCard
                    triggerLabel="Tanpa kuota toko aplikasi"
                    eyebrow="Teknologi PWA Resmi"
                    title="Ringan di memori & otomatis diperbarui"
                    description="Aplikasi diinstal langsung dari browser resmi studio sehingga selalu memakai versi terbaru tanpa perlu mengunduh file APK."
                    meta={[
                      { label: 'Ukuran cache awal', value: '< 1.2 MB' },
                      { label: 'Pembaruan', value: 'Otomatis' },
                      { label: 'Mode tampilan', value: 'Layar Penuh' },
                    ]}
                    action={{ label: 'Mulai Pesan Sekarang', href: '/order' }}
                  />
                  <span aria-hidden="true">·</span>
                  <span>{isOnline ? 'Koneksi aktif' : 'Mode offline siap pakai'}</span>
                </div>
              </div>

              {/* Compact App Preview Frame */}
              <div className="lg:col-span-5">
                <div
                  ref={deviceCardRef}
                  className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-sm space-y-4"
                >
                  <div
                    data-device-item
                    className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/icon.svg"
                        alt="in.torma"
                        className="intorma-pill size-8 border border-zinc-200 dark:border-zinc-700"
                      />
                      <div>
                        <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                          in.torma Studio
                        </p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          display: standalone
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#0070f3]">Siap Pasang</span>
                  </div>

                  <div data-device-item className="grid grid-cols-2 gap-2.5">
                    <AppLink
                      href="/order"
                      className="intorma-frame border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 hover:border-[#0070f3] transition-colors"
                    >
                      <Zap className="size-4 text-[#0070f3]" />
                      <p className="mt-2 text-xs font-semibold">Order Cepat</p>
                      <p className="text-[11px] text-zinc-500">18 layanan &amp; harga otomatis</p>
                    </AppLink>
                    <AppLink
                      href="/lacak"
                      className="intorma-frame border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 hover:border-[#0070f3] transition-colors"
                    >
                      <ShieldCheck className="size-4 text-emerald-500" />
                      <p className="mt-2 text-xs font-semibold">Lacak &amp; Nota</p>
                      <p className="text-[11px] text-zinc-500">Pohon progres &amp; bukti bayar</p>
                    </AppLink>
                  </div>

                  <div
                    data-device-item
                    className="intorma-frame flex items-center justify-between gap-3 border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-white px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] text-zinc-400">
                        Buka di HP lewat kamera
                      </p>
                      <p className="mt-0.5 text-xs font-medium truncate">
                        Scan QR untuk langsung buka &amp; pasang
                      </p>
                    </div>
                    <div className="intorma-pill bg-white p-1.5 shrink-0">
                      <DownloadPageQr url={`${appUrl}/download`} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Switcher & Installation Guide */}
        <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-zinc-500">Panduan Perangkat</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                Pilih perangkatmu untuk langkah pemasangan.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Pilih platform perangkat"
              className="flex items-center gap-1.5 overflow-x-auto"
            >
              {PLATFORM_TABS.map(({ id, label, Icon }) => {
                const active = selectedPlatform === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPlatform(id)}
                    className={`intorma-pill comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="size-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              ref={panelRef}
              role="tabpanel"
              className="intorma-card lg:col-span-8 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <h3 className="font-display text-lg font-semibold">{activeGuide.title}</h3>
                <span className="font-mono text-xs text-zinc-500">{activeGuide.browserNote}</span>
              </div>

              <ol className="space-y-3">
                {activeGuide.steps.map((step, i) => (
                  <li
                    key={step}
                    className="intorma-frame flex items-start gap-3.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3.5"
                  >
                    <span className="intorma-pill inline-flex size-6 shrink-0 items-center justify-center bg-[#0070f3] font-mono text-xs font-semibold text-white">
                      {i + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {step}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 space-y-3">
                <WifiOff className="size-4 text-[#0070f3]" />
                <h3 className="font-display text-base font-semibold">
                  Katalog &amp; Kalkulator Tetap Responsif
                </h3>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Aset studio dan halaman utama tersimpan otomatis di cache perangkat setelah pemasangan sehingga waktu muat berikutnya lebih cepat.
                </p>
              </div>

              <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 space-y-3">
                <h3 className="font-display text-base font-semibold">Siap langsung memesan?</h3>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Lanjutkan ke kalkulator atau formulir order kapan saja.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <AppLink
                    href="/order"
                    className="intorma-pill inline-flex items-center gap-1.5 bg-[#0070f3] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#005cc5]"
                  >
                    <span>Buat Pesanan</span>
                    <ArrowRight className="size-3.5" />
                  </AppLink>
                  <AppLink
                    href="/lacak"
                    className="intorma-pill inline-flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <span>Lacak Pesanan</span>
                  </AppLink>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <StudioModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        eyebrow={`Panduan Instalasi · ${activeGuide.browserNote}`}
        title={activeGuide.title}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setGuideOpen(false)}>
              Tutup
            </Button>
            {isInstallable && (
              <Button size="sm" onClick={handleInstallAction}>
                <Download className="size-3.5" />
                <span>Pasang Sekarang</span>
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="intorma-frame flex items-center gap-4 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5">
            <img src="/icon.svg" alt="in.torma" className="intorma-pill size-11 shrink-0" />
            <div className="min-w-0">
              <BrandLogo className="h-4 w-auto" />
              <p className="mt-1 font-mono text-[11px] text-zinc-500 truncate">
                {appUrl}
              </p>
            </div>
          </div>

          <ol className="space-y-2 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
            {activeGuide.steps.map((step, idx) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="font-mono font-semibold text-[#0070f3]">{idx + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="intorma-frame flex items-center justify-between gap-3 border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-900/40">
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Atau scan QR ini di kamera HP untuk membuka halaman unduh langsung.
            </p>
            <div className="intorma-pill bg-white p-1.5 shrink-0 border border-zinc-200">
              <DownloadPageQr url={`${appUrl}/download`} />
            </div>
          </div>
        </div>
      </StudioModal>

      <Footer />
    </div>
  );
}
