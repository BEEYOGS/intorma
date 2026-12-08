/* Service worker tambahan untuk Web Push in.torma.
 * Diimpor oleh service worker Workbox (generateSW) lewat importScripts.
 * Tidak memakai cache aplikasi; fokusnya menampilkan notifikasi saat app tertutup.
 */
'use strict';

const PUSH_DEFAULT = {
  title: 'in.torma',
  body: 'Ada kabar baru dari studio.',
  url: '/',
  tag: 'in-torma',
  icon: '/pwa-192x192.png',
  badge: '/pwa-192x192.png',
};

function readPayload(event) {
  if (!event.data) return { ...PUSH_DEFAULT };
  try {
    const parsed = event.data.json();
    if (!parsed || typeof parsed !== 'object') return { ...PUSH_DEFAULT };
    return {
      ...PUSH_DEFAULT,
      ...parsed,
      data: parsed.data && typeof parsed.data === 'object' ? parsed.data : {},
    };
  } catch {
    try {
      const text = event.data.text();
      return text ? { ...PUSH_DEFAULT, body: String(text).slice(0, 300) } : { ...PUSH_DEFAULT };
    } catch {
      return { ...PUSH_DEFAULT };
    }
  }
}

self.addEventListener('push', (event) => {
  const payload = readPayload(event);
  const url = (() => {
    const raw = String(payload.url || payload.data?.url || '/');
    try {
      const parsed = new URL(raw, self.location.origin);
      return parsed.origin === self.location.origin ? parsed.pathname + parsed.search : '/';
    } catch {
      return '/';
    }
  })();

  const options = {
    body: String(payload.body || PUSH_DEFAULT.body).slice(0, 500),
    icon: payload.icon || PUSH_DEFAULT.icon,
    badge: payload.badge || PUSH_DEFAULT.badge,
    tag: String(payload.tag || PUSH_DEFAULT.tag).slice(0, 80),
    data: { ...payload.data, url },
    requireInteraction: Boolean(payload.requireInteraction),
    timestamp: Number(payload.timestamp) || Date.now(),
    renotify: false,
    silent: false,
    actions: [{ action: 'open', title: 'Buka' }],
  };

  event.waitUntil(
    self.registration.showNotification(String(payload.title || PUSH_DEFAULT.title).slice(0, 120), options),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (() => {
    const raw = String(event.notification.data?.url || '/');
    try {
      const parsed = new URL(raw, self.location.origin);
      return parsed.origin === self.location.origin ? parsed.href : self.location.origin;
    } catch {
      return self.location.origin;
    }
  })();

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          if ('navigate' in client) await client.navigate(target);
          await client.focus();
          client.postMessage({ type: 'intorma:push-open', url: target });
          return;
        } catch {
          // Coba jendela berikutnya.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
