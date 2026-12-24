import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from './local-store';

export const PWA_DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function isPwaPromptDismissed(
  storage: Storage | undefined = safeLocalStorage(),
  now = Date.now(),
  cooldownMs = PWA_DISMISS_COOLDOWN_MS,
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(STORAGE_KEYS.pwaInstallDismissed);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
    return now - timestamp < cooldownMs;
  } catch {
    return false;
  }
}

export function savePwaPromptDismissed(
  storage: Storage | undefined = safeLocalStorage(),
  now = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const key: string = STORAGE_KEYS.pwaInstallDismissed;
    storage.setItem(key, String(now));
    return true;
  } catch {
    return false;
  }
}

export function clearPwaPromptDismissed(
  storage: Storage | undefined = safeLocalStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEYS.pwaInstallDismissed);
  } catch {
    // mode privat / penyimpanan diblokir
  }
}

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
  const [isDismissed, setIsDismissed] = useState(() => isPwaPromptDismissed());
  const [platform, setPlatform] = useState<InstallPlatform>('desktop');

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);
    setIsDismissed(isPwaPromptDismissed());

    setPlatform(
      detectInstallPlatform(window.navigator.userAgent, window.navigator.maxTouchPoints || 0),
    );

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      if (isPwaPromptDismissed()) {
        setIsDismissed(true);
        return;
      }
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsDismissed(false);
      clearPwaPromptDismissed();
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    savePwaPromptDismissed();
    setIsDismissed(true);
    setDeferredPrompt(null);
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setIsDismissed(false);
      clearPwaPromptDismissed();
      setDeferredPrompt(null);
      return true;
    }
    dismiss();
    return false;
  };

  return {
    isInstallable: !!deferredPrompt && !isDismissed,
    isInstalled,
    isDismissed,
    platform,
    isIOS: platform === 'ios',
    install,
    dismiss,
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
