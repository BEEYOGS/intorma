/* in.torma service worker — hanya aset publik dan halaman publik yang di-cache. */
const CACHE = "intorma-v67";
const SHELL = [
  "/",
  "/?source=installed_app",
  "/order",
  "/kalkulator",
  "/lacak",
  "/offline.html",
  "/icon.svg?v=4",
  "/icons/icon-192.png?v=5",
  "/icons/icon-512.png?v=5",
  "/logos/qris.svg",
  "/logos/bca.svg",
  "/logos/bni.svg",
  "/logos/bri.svg",
  "/logos/permata.svg",
  "/manifest.webmanifest?v=6",
];

// Halaman yang memuat data pelanggan tidak boleh tersimpan di Cache Storage,
// termasuk setelah logout atau saat perangkat dipakai bersama.
const PUBLIC_PAGES = new Set([
  "/",
  "/order",
  "/kalkulator",
  "/lacak",
  "/offline.html",
  "/tentang",
  "/kontak",
  "/contact",
  "/privacy",
  "/faq",
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("intorma-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-cache") {
    event.waitUntil(caches.delete(CACHE));
  }
});

/**
 * Tujuan klik notifikasi harus lolos allowlist positif. Daftar ini sepadan
 * dengan NOTIFICATION_PATH_PREFIXES di src/lib/notification-center.ts; jalur di
 * luar daftar jatuh ke beranda, BUKAN ke /admin, karena pelanggan tidak punya
 * akses ke panel admin.
 */
const NOTIFICATION_PATHS = ["/admin", "/akun/", "/portal", "/lacak/", "/nota/", "/bayar/"];

function notificationTarget(raw) {
  let candidate;
  try {
    candidate = new URL(typeof raw === "string" && raw ? raw : "/", self.location.origin);
  } catch {
    candidate = new URL("/", self.location.origin);
  }
  if (candidate.origin !== self.location.origin) return "/";
  const path = candidate.pathname;
  const allowed = NOTIFICATION_PATHS.some((prefix) =>
    prefix === "/admin"
      ? path === "/admin" || path.startsWith("/admin/")
      : path === prefix || path.startsWith(prefix),
  );
  return allowed ? `${path}${candidate.search}${candidate.hash}` : "/";
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" ? payload.title.slice(0, 80) : "in.torma";
  const body =
    typeof payload.body === "string" ? payload.body.slice(0, 180) : "Ada pembaruan yang perlu ditinjau.";
  const tag = typeof payload.tag === "string" ? payload.tag.slice(0, 80) : "intorma-update";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: "/icons/icon-192.png?v=5",
      badge: "/icon.svg?v=5",
      data: { url: notificationTarget(payload.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = `${self.location.origin}${notificationTarget(event.notification.data?.url)}`;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        if ("navigate" in client) await client.navigate(target);
        return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Jangan pernah cache area admin, portal, pembayaran, nota, atau endpoint API.
  if (
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/portal") ||
    url.pathname.startsWith("/akun/") ||
    url.pathname.startsWith("/bayar") ||
    url.pathname.startsWith("/nota") ||
    url.pathname.startsWith("/masuk") ||
    /(^|\/)(lacak|nota|bayar)\/[^/]+/.test(url.pathname)
  ) {
    return;
  }

  if (req.mode === "navigate") {
    const cacheable = PUBLIC_PAGES.has(url.pathname);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          // Manifest start_url memakai query ?source=installed_app; abaikan
          // query saat mencari halaman yang sudah di-precache.
          const cached = cacheable ? await caches.match(req, { ignoreSearch: true }) : null;
          if (cached) return cached;
          const offline = await caches.match("/offline.html");
          return offline || Response.error();
        }),
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    /\.(png|svg|jpg|jpeg|webp|woff2|css|js|webmanifest)$/i.test(url.pathname);

  if (!isStatic) return;

  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
