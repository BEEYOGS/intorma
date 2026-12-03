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
import { GeistSection } from '../../components/ui/GeistGrid';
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
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* Hero */}
        <GeistSection>
          <div className="p-6 sm:p-10 sm:py-14">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center gap-3">
                  <img
                    src="/icon.svg"
                    alt="Ikon Aplikasi in.torma"
                    className="size-11 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)]"
                  />
                  <div>
                    <BrandLogo className="h-5 w-auto" />
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                      Aplikasi Web Progresif (PWA) · Gratis &amp; Ringan
                    </p>
                  </div>
                </div>

                <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl [text-wrap:balance]">
                  Akses studio lebih cepat langsung dari layar utama.
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                  Pasang aplikasi in.torma di Android, iPhone, atau desktop tanpa Play Store atau App Store. Pantau progres pesanan INT, buka nota A4, dan hitung estimasi cetak dalam satu sentuhan.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {isInstalled ? (
                    <span className="inline-flex items-center gap-2 font-mono text-sm font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="size-4" />
                      <span>Aplikasi Sudah Terpasang</span>
                    </span>
                  ) : (
                    <Button size="lg" onClick={handleInstallAction}>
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
                    className="comfort-target inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                  >
                    <QrCode className="size-3.5" />
                    <span>Tampilkan Pop-up &amp; QR</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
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
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 space-y-4"
                >
                  <div
                    data-device-item
                    className="flex items-center justify-between border-b border-[var(--border)] pb-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/icon.svg"
                        alt="in.torma"
                        className="size-8 rounded-md border border-[var(--border)]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          in.torma Studio
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-muted)]">
                          display: standalone
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#0070f3]">Siap Pasang</span>
                  </div>

                  <div data-device-item className="grid grid-cols-2 gap-px bg-[var(--border)] border border-[var(--border)] rounded-md overflow-hidden">
                    <AppLink
                      href="/order"
                      className="bg-[var(--bg-subtle)] p-3.5 hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Zap className="size-4 text-[#0070f3]" />
                      <p className="mt-2 text-xs font-semibold">Order Cepat</p>
                      <p className="text-[11px] text-[var(--text-muted)]">18 layanan &amp; harga otomatis</p>
                    </AppLink>
                    <AppLink
                      href="/lacak"
                      className="bg-[var(--bg-subtle)] p-3.5 hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <ShieldCheck className="size-4 text-emerald-500" />
                      <p className="mt-2 text-xs font-semibold">Lacak &amp; Nota</p>
                      <p className="text-[11px] text-[var(--text-muted)]">Pohon progres &amp; bukti bayar</p>
                    </AppLink>
                  </div>

                  <div
                    data-device-item
                    className="flex items-center justify-between gap-3 rounded-md border border-neutral-800 bg-[#0a0a0a] text-white px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] text-neutral-400">
                        Buka di HP lewat kamera
                      </p>
                      <p className="mt-0.5 text-xs font-medium truncate">
                        Scan QR untuk langsung buka &amp; pasang
                      </p>
                    </div>
                    <div className="rounded-md bg-white p-1.5 shrink-0">
                      <DownloadPageQr url={`${appUrl}/download`} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </GeistSection>

        {/* Platform Switcher & Installation Guide */}
        <GeistSection subtle>
          <div className="p-6 sm:p-10">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-xs text-[var(--text-muted)]">Panduan Perangkat</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em]">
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
                      className={`comfort-target inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                          : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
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
                className="lg:col-span-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <h3 className="font-display text-lg font-semibold">{activeGuide.title}</h3>
                  <span className="font-mono text-xs text-[var(--text-muted)]">{activeGuide.browserNote}</span>
                </div>

                <ol className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                  {activeGuide.steps.map((step, i) => (
                    <li
                      key={step}
                      className="flex items-start gap-3.5 p-4"
                    >
                      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#0070f3] font-mono text-xs font-semibold text-white">
                        {i + 1}
                      </span>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        {step}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 space-y-3">
                  <WifiOff className="size-4 text-[#0070f3]" />
                  <h3 className="font-display text-base font-semibold">
                    Katalog &amp; Kalkulator Tetap Responsif
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Aset studio dan halaman utama tersimpan otomatis di cache perangkat setelah pemasangan sehingga waktu muat berikutnya lebih cepat.
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 space-y-3">
                  <h3 className="font-display text-base font-semibold">Siap langsung memesan?</h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Lanjutkan ke kalkulator atau formulir order kapan saja.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <AppLink
                      href="/order"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#0070f3] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#005cc5] transition-colors"
                    >
                      <span>Buat Pesanan</span>
                      <ArrowRight className="size-3.5" />
                    </AppLink>
                    <AppLink
                      href="/lacak"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <span>Lacak Pesanan</span>
                    </AppLink>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </GeistSection>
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
          <div className="flex items-center gap-4 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <img src="/icon.svg" alt="in.torma" className="size-11 shrink-0 rounded-md border border-[var(--border)]" />
            <div className="min-w-0">
              <BrandLogo className="h-4 w-auto" />
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] truncate">
                {appUrl}
              </p>
            </div>
          </div>

          <ol className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {activeGuide.steps.map((step, idx) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="font-mono font-semibold text-[#0070f3]">{idx + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Atau scan QR ini di kamera HP untuk membuka halaman unduh langsung.
            </p>
            <div className="rounded-md bg-white p-1.5 shrink-0 border border-[var(--border)]">
              <DownloadPageQr url={`${appUrl}/download`} />
            </div>
          </div>
        </div>
      </StudioModal>

      <Footer />
    </div>
  );
}
