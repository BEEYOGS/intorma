/**
 * Pembantu Progressive Web App: deteksi platform, panduan pasang, prompt
 * instalasi, dan status koneksi. Bagian murni (deteksi platform) bisa diuji
 * tanpa DOM; hook Vue hanya membungkusnya.
 */
import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from 'vue';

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
  if (/iphone|ipad|ipod/.test(ua) || isAppleTouchMac) return 'ios';
  if (/android/.test(ua)) return 'android';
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

interface InstallState {
  installable: boolean;
  installed: boolean;
  platform: InstallPlatform;
}

const installState = ref<InstallState>({
  installable: false,
  installed: false,
  platform: 'desktop',
});
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let bound = false;

function bindInstallEvents(): void {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  installState.value = {
    installable: false,
    installed: standalone,
    platform: detectInstallPlatform(window.navigator.userAgent, window.navigator.maxTouchPoints || 0),
  };
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    installState.value = { ...installState.value, installable: true };
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installState.value = { ...installState.value, installed: true, installable: false };
  });
}

export function usePWAInstall() {
  bindInstallEvents();
  const state = readonly(installState);

  async function install(): Promise<boolean> {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredPrompt = null;
      installState.value = { ...installState.value, installed: true, installable: false };
      return true;
    }
    return false;
  }

  return { state, install };
}

const online = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);
let onlineBound = false;

export function useOnlineStatus(): Ref<boolean> {
  if (!onlineBound && typeof window !== 'undefined') {
    onlineBound = true;
    window.addEventListener('online', () => (online.value = true));
    window.addEventListener('offline', () => (online.value = false));
  }
  return online;
}

/** Status koneksi untuk komponen yang hanya ingin membaca. */
export const connectionOnline = readonly(online);

export function useLifecycle(fn: () => void | (() => void)): void {
  onMounted(fn);
  onBeforeUnmount(() => undefined);
}
