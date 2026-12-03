import { useEffect, useState } from 'react';

export type InstallPlatform = 'android' | 'ios' | 'desktop';

export interface PlatformGuide {
  platform: InstallPlatform;
  title: string;
  browserNote: string;
  steps: string[];
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function detectInstallPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();
  const isAppleTouchMac = ua.includes('macintosh') && maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(ua) || isAppleTouchMac) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function getPlatformInstallGuide(platform: InstallPlatform): PlatformGuide {
  switch (platform) {
    case 'ios':
      return {
        platform: 'ios',
        title: 'Pasang di iPhone / iPad',
        browserNote: 'Safari (iOS 16.4 ke atas)',
        steps: [
          'Buka situs ini di browser Safari (bukan browser dalam aplikasi).',
          'Ketuk tombol Bagikan (ikon kotak dengan panah ke atas) di bilah bawah atau atas.',
          'Gulir ke bawah lalu pilih "Tambah ke Layar Utama" (Add to Home Screen).',
          'Ketuk "Tambah" di pojok kanan atas — ikon in.torma langsung muncul di layar utama.',
        ],
      };
    case 'android':
      return {
        platform: 'android',
        title: 'Pasang di Android',
        browserNote: 'Google Chrome / Edge / Samsung Internet',
        steps: [
          'Ketuk tombol "Pasang Aplikasi Sekarang" di halaman ini jika prompt otomatis muncul.',
          'Jika prompt belum muncul, ketuk menu titik tiga (⋮) di pojok kanan atas Chrome.',
          'Pilih "Tambahkan ke layar utama" atau "Instal aplikasi", lalu konfirmasi.',
        ],
      };
    default:
      return {
        platform: 'desktop',
        title: 'Pasang di Desktop (Windows / macOS)',
        browserNote: 'Google Chrome / Microsoft Edge / Arc',
        steps: [
          'Klik tombol "Pasang Aplikasi Sekarang" atau klik ikon instalasi di bilah alamat browser.',
          'Konfirmasi pemasangan agar jendela aplikasi studio terbuka mandiri tanpa tab browser.',
          'Akses cepat Katalog, Kalkulator, Lacak Pesanan, dan Konsol langsung dari desktop.',
        ],
      };
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>('desktop');

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    setPlatform(
      detectInstallPlatform(window.navigator.userAgent, window.navigator.maxTouchPoints || 0),
    );

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    platform,
    isIOS: platform === 'ios',
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
