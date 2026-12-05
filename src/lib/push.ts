/**
 * Klien Web Push: izin, langganan PushManager, sinkronisasi ke server.
 * Notifikasi tetap tampil lewat service worker meski tab/aplikasi ditutup.
 */
import {
  api,
  type PushConfigResponse,
  type SerializedPushSubscription,
} from './api';

export type PushUiState =
  | 'checking'
  | 'unsupported'
  | 'needs-install'
  | 'insecure'
  | 'server-off'
  | 'default'
  | 'denied'
  | 'subscribed'
  | 'error';

export interface PushStatus {
  state: PushUiState;
  message: string;
  config?: PushConfigResponse;
}

export interface PushActionResult {
  ok: boolean;
  state: PushUiState;
  message: string;
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  return /macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

export function supportsWebPush(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function waitForServiceWorker(timeoutMs = 10_000): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/').catch(() => null);
  if (existing?.active) return existing;
  try {
    return await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return existing ?? null;
  }
}

async function getSubscription(): Promise<PushSubscription | null> {
  const registration = await waitForServiceWorker();
  if (!registration) return null;
  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

function serialize(subscription: PushSubscription): SerializedPushSubscription {
  const json = subscription.toJSON() as {
    endpoint?: string;
    expirationTime?: number | null;
    keys?: { p256dh?: string; auth?: string };
  };
  return {
    endpoint: json.endpoint || subscription.endpoint,
    expirationTime: json.expirationTime ?? subscription.expirationTime ?? null,
    keys: {
      p256dh: json.keys?.p256dh || '',
      auth: json.keys?.auth || '',
    },
  };
}

function friendlyError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError') return 'Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di browser.';
  if (name === 'AbortError') return 'Pendaftaran notifikasi dibatalkan browser. Coba lagi.';
  if (name === 'InvalidStateError') return 'Perangkat belum siap menerima notifikasi. Muat ulang lalu coba lagi.';
  const message = err instanceof Error ? err.message : '';
  return message && message.length < 180 ? message : 'Gagal mengaktifkan notifikasi tembus.';
}

/** Status awal yang jujur: dukungan browser, izin, server, dan langganan aktif. */
export async function readPushStatus(): Promise<PushStatus> {
  if (typeof window === 'undefined') {
    return { state: 'unsupported', message: 'Notifikasi hanya tersedia di browser.' };
  }
  if (!window.isSecureContext) {
    return {
      state: 'insecure',
      message: 'Notifikasi tembus butuh koneksi aman (HTTPS) atau localhost.',
    };
  }
  if (isIosDevice() && !isStandalonePwa()) {
    return {
      state: 'needs-install',
      message: 'Di iPhone/iPad, pasang in.torma ke Layar Utama dulu agar notifikasi bisa masuk.',
    };
  }
  if (!supportsWebPush()) {
    return {
      state: 'unsupported',
      message: 'Browser ini belum mendukung notifikasi push. Pakai Chrome, Edge, Firefox, atau Safari terbaru.',
    };
  }

  let config: PushConfigResponse | undefined;
  try {
    config = await api.pushConfig();
  } catch {
    return { state: 'error', message: 'Server notifikasi belum dapat dihubungi.' };
  }
  if (!config.configured) {
    return {
      state: 'server-off',
      message: 'Notifikasi tembus belum diaktifkan di server studio.',
      config,
    };
  }

  if (Notification.permission === 'denied') {
    return {
      state: 'denied',
      message: 'Izin notifikasi diblokir. Buka setelan situs di browser untuk mengizinkan kembali.',
      config,
    };
  }

  if (Notification.permission === 'granted') {
    const subscription = await getSubscription();
    if (subscription) {
      return {
        state: 'subscribed',
        message: 'Perangkat ini aktif menerima notifikasi walau aplikasi ditutup.',
        config,
      };
    }
  }

  return {
    state: 'default',
    message: 'Aktifkan sekali di perangkat ini. Setelah itu kabar pesanan tetap masuk walau app ditutup.',
    config,
  };
}

/** Minta izin (harus dari klik pengguna), berlangganan, lalu simpan ke server. */
export async function enableWebPush(customerWa?: string): Promise<PushActionResult> {
  if (!supportsWebPush()) {
    return { ok: false, state: 'unsupported', message: 'Browser ini belum mendukung notifikasi tembus.' };
  }
  if (isIosDevice() && !isStandalonePwa()) {
    return {
      ok: false,
      state: 'needs-install',
      message: 'Pasang in.torma ke Layar Utama dulu, lalu buka dari ikon tersebut.',
    };
  }

  let config: PushConfigResponse;
  try {
    config = await api.pushConfig();
  } catch {
    return { ok: false, state: 'error', message: 'Server notifikasi belum dapat dihubungi.' };
  }
  if (!config.configured || !config.publicKey) {
    return {
      ok: false,
      state: 'server-off',
      message: 'Notifikasi tembus belum diaktifkan di server studio.',
    };
  }

  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return { ok: false, state: 'error', message: 'Browser gagal meminta izin notifikasi.' };
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      state: permission === 'denied' ? 'denied' : 'default',
      message:
        permission === 'denied'
          ? 'Izin notifikasi ditolak. Izinkan lewat setelan situs lalu coba lagi.'
          : 'Izin notifikasi belum diberikan.',
    };
  }

  const registration = await waitForServiceWorker();
  if (!registration) {
    return { ok: false, state: 'error', message: 'Service worker belum siap. Muat ulang halaman lalu coba lagi.' };
  }

  let subscription = await getSubscription();
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      });
    } catch (err) {
      return { ok: false, state: 'error', message: friendlyError(err) };
    }
  }

  try {
    await api.pushSubscribe(serialize(subscription), customerWa);
  } catch (err) {
    return { ok: false, state: 'error', message: friendlyError(err) };
  }

  return {
    ok: true,
    state: 'subscribed',
    message: 'Notifikasi tembus aktif di perangkat ini.',
  };
}

/** Sinkronkan langganan yang sudah ada tanpa memunculkan prompt izin. */
export async function syncWebPush(customerWa?: string): Promise<boolean> {
  if (!supportsWebPush() || Notification.permission !== 'granted') return false;
  const subscription = await getSubscription();
  if (!subscription) return false;
  try {
    await api.pushSubscribe(serialize(subscription), customerWa);
    return true;
  } catch {
    return false;
  }
}

/** Matikan di perangkat ini dan hapus endpoint dari server. */
export async function disableWebPush(customerWa?: string): Promise<PushActionResult> {
  const subscription = await getSubscription();
  if (!subscription) {
    return { ok: true, state: 'default', message: 'Perangkat ini belum berlangganan.' };
  }
  try {
    await api.pushUnsubscribe(serialize(subscription), customerWa);
  } catch {
    // Tetap lepas langganan browser agar tidak ada notifikasi liar.
  }
  try {
    await subscription.unsubscribe();
  } catch {
    return { ok: false, state: 'error', message: 'Browser gagal melepas langganan notifikasi.' };
  }
  return { ok: true, state: 'default', message: 'Notifikasi tembus dimatikan di perangkat ini.' };
}

export async function sendTestPush(customerWa?: string): Promise<{ sent: number; failed: number }> {
  const result = await api.pushTest(customerWa);
  return { sent: result.sent, failed: result.failed };
}
