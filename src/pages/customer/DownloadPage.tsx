import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { QRCodeSVG } from 'qrcode.react';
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
} from '../../components/ui/d2-icons';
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
  return (
    <QRCodeSVG
      value={url}
      size={128}
      level="M"
      marginSize={4}
      fgColor="#09090b"
      bgColor="#ffffff"
      title="QR tautan pasang aplikasi"
      className="h-24 w-24 shrink-0 sm:h-32 sm:w-32"
    />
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
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        {/* Hero */}
        <section className="border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell py-8 md:py-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-5 lg:col-span-7">
                <div className="hidden items-center gap-3 sm:flex">
                  <img
                    src="/icon.svg"
                    alt="Ikon aplikasi in.torma"
                    className="size-10 shrink-0 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]"
                  />
                  <div>
                    <BrandLogo className="h-4 w-auto" />
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                      PWA · Gratis &amp; ringan
                    </p>
                  </div>
                </div>

                <div>
                  <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                    <AppLink href="/" className="hover:text-[var(--v2-text-base)]">Beranda</AppLink>
                    <span aria-hidden="true">/</span>
                    <span className="text-[var(--v2-text-muted)]">Aplikasi</span>
                  </nav>
                  <h1 className="mt-2 max-w-2xl text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.85rem]">
                    Akses studio lebih cepat langsung dari layar utama.
                  </h1>
                  <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                    Pasang di Android, iPhone, atau desktop tanpa Play Store atau App Store. Pantau
                    progres pesanan INT, buka nota A4, dan hitung estimasi cetak dalam satu sentuhan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isInstalled ? (
                    <span className="inline-flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-1.5 font-mono text-xs text-[var(--v2-success-fg)]">
                      <CheckCircle2 className="size-4" />
                      <span>Aplikasi sudah terpasang</span>
                    </span>
                  ) : (
                    <button type="button" onClick={handleInstallAction} className="oc-btn oc-btn-primary h-10 w-full px-4 text-xs font-semibold sm:w-auto">
                      <Download aria-hidden="true" className="size-4" />
                      <span>
                        {isInstallable ? 'Pasang aplikasi' : 'Pasang / buka panduan'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="oc-btn oc-btn-neutral h-10 w-full px-4 text-xs sm:w-auto"
                  >
                    <QrCode aria-hidden="true" className="size-4" />
                    <span>Pop-up &amp; QR</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 text-xs text-[var(--v2-text-faint)]">
                  <ContextCard
                    triggerLabel="Tanpa kuota toko aplikasi"
                    eyebrow="Teknologi PWA resmi"
                    title="Ringan di memori & otomatis diperbarui"
                    description="Aplikasi diinstal langsung dari browser resmi studio sehingga selalu memakai versi terbaru tanpa perlu mengunduh file APK."
                    meta={[
                      { label: 'Ukuran cache awal', value: '< 1.2 MB' },
                      { label: 'Pembaruan', value: 'Otomatis' },
                      { label: 'Mode tampilan', value: 'Layar penuh' },
                    ]}
                    action={{ label: 'Mulai pesan sekarang', href: '/order' }}
                  />
                  <span aria-hidden="true">·</span>
                  <span>{isOnline ? 'Koneksi aktif' : 'Mode offline siap pakai'}</span>
                </div>
              </div>

              {/* App preview frame */}
              <div className="lg:col-span-5">
                <div
                  ref={deviceCardRef}
                  className="space-y-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4 md:p-5"
                >
                  <div
                    data-device-item
                    className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] pb-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/icon.svg"
                        alt="in.torma"
                        className="size-8 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[var(--v2-text-base)]">
                          in.torma Studio
                        </p>
                        <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                          display: standalone
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--v2-success-fg)]">
                      Siap pasang
                    </span>
                  </div>

                  <div
                    data-device-item
                    className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)]"
                  >
                    <AppLink
                      href="/order"
                      className="bg-[var(--v2-bg-base)] p-3.5 transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                    >
                      <Zap className="size-4 text-[var(--v2-text-accent)]" />
                      <p className="mt-2 text-xs font-semibold text-[var(--v2-text-base)]">Order cepat</p>
                      <p className="text-[11px] text-[var(--v2-text-faint)]">18 layanan &amp; harga otomatis</p>
                    </AppLink>
                    <AppLink
                      href="/lacak"
                      className="bg-[var(--v2-bg-base)] p-3.5 transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                    >
                      <ShieldCheck className="size-4 text-[var(--v2-success-fg)]" />
                      <p className="mt-2 text-xs font-semibold text-[var(--v2-text-base)]">Lacak &amp; nota</p>
                      <p className="text-[11px] text-[var(--v2-text-faint)]">Pohon progres &amp; bukti bayar</p>
                    </AppLink>
                  </div>

                  <div
                    data-device-item
                    className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                        Buka di HP lewat kamera
                      </p>
                      <p className="mt-1 text-xs font-medium leading-snug text-[var(--v2-text-base)]">
                        Scan QR untuk langsung buka &amp; pasang
                      </p>
                    </div>
                    <div className="shrink-0 rounded-[4px] bg-white p-1.5">
                      <DownloadPageQr url={appUrl + '/download'} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Panduan perangkat */}
        <section className="bg-[var(--v2-bg-base)]">
          <div className="shell py-8 md:py-10">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">Panduan perangkat</p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">Pilih perangkatmu untuk langkah pemasangan.</h2>
              </div>

              <div
                role="tablist"
                aria-label="Pilih platform perangkat"
                className="flex flex-wrap items-center gap-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-0.5"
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
                      className={`comfort-target inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                          : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      <Icon className="size-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
              <div
                ref={panelRef}
                role="tabpanel"
                className="space-y-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5 md:p-6 lg:col-span-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] pb-3">
                  <h3 className="text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                    {activeGuide.title}
                  </h3>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                    {activeGuide.browserNote}
                  </span>
                </div>

                <ol className="divide-y divide-[var(--v2-border-muted)] overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
                  {activeGuide.steps.map((step, i) => (
                    <li key={step} className="flex items-start gap-3.5 p-4">
                      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-inverse)]">
                        {i + 1}
                      </span>
                      <p className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                        {step}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-4 lg:col-span-4">
                <div className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5">
                  <WifiOff className="size-4 text-[var(--v2-text-base)]" />
                  <h3 className="text-sm font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">
                    Katalog &amp; kalkulator tetap responsif
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                    Aset studio dan halaman utama tersimpan otomatis di cache perangkat setelah
                    pemasangan sehingga waktu muat berikutnya lebih cepat.
                  </p>
                </div>

                <div className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5">
                  <h3 className="text-sm font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">Siap langsung memesan?</h3>
                  <p className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                    Lanjutkan ke kalkulator atau formulir order kapan saja.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <AppLink href="/order" className="oc-btn oc-btn-primary h-9 px-3.5 text-xs font-semibold">
                      <span>Buat pesanan</span>
                      <ArrowRight className="size-3.5" />
                    </AppLink>
                    <AppLink href="/lacak" className="oc-btn oc-btn-neutral h-9 px-3.5 text-xs">
                      <span>Lacak pesanan</span>
                    </AppLink>
                  </div>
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
          <div className="flex items-center gap-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
            <img src="/icon.svg" alt="in.torma" className="size-11 shrink-0 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)]" />
            <div className="min-w-0">
              <BrandLogo className="h-4 w-auto" />
              <p className="mt-1 truncate font-mono text-[11px] text-[var(--v2-text-faint)]">
                {appUrl}
              </p>
            </div>
          </div>

          <ol className="space-y-2 text-xs leading-relaxed text-[var(--v2-text-muted)]">
            {activeGuide.steps.map((step, idx) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-accent)]">{idx + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
            <p className="text-xs text-[var(--v2-text-muted)]">
              Atau scan QR ini di kamera HP untuk membuka halaman unduh langsung.
            </p>
            <div className="shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-white p-1.5">
              <DownloadPageQr url={`${appUrl}/download`} />
            </div>
          </div>
        </div>
      </StudioModal>

      <Footer />
    </div>
  );
}