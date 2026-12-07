/**
 * Metadata SEO per rute.
 *
 * Model murni (tanpa DOM) supaya bisa diuji dan dipakai ulang di server.
 */

export interface RouteMeta {
  /** Judul tab peramban lengkap, termasuk akhiran brand. */
  title: string;
  description: string;
  /** Halaman privat/transaksional: jangan diindeks mesin pencari. */
  noindex?: boolean;
}

export const SITE_NAME = 'in.torma';

export const DEFAULT_DESCRIPTION =
  'Studio desain dan cetak presisi di Indonesia. Hitung spesifikasi otomatis, pesan online, dan pantau progres produksi secara transparan.';

export const NOT_FOUND_META: RouteMeta = {
  title: `Halaman Tidak Ditemukan — ${SITE_NAME}`,
  description: 'Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.',
  noindex: true,
};

const STATIC_ROUTES: Record<string, RouteMeta> = {
  '/': { title: `${SITE_NAME} — Studio Desain & Cetak`, description: DEFAULT_DESCRIPTION },
  '/katalog': {
    title: `Katalog Layanan — ${SITE_NAME}`,
    description:
      'Jelajahi layanan desain dan cetak in.torma: logo, poster, kemasan, spanduk, stiker, kaos DTF, dan lainnya dengan harga transparan.',
  },
  '/kalkulator': {
    title: `Kalkulator Cetak — ${SITE_NAME}`,
    description:
      'Hitung estimasi biaya cetak secara otomatis berdasarkan layanan, ukuran, jumlah, dan opsi finishing sebelum memesan.',
  },
  '/lacak': {
    title: `Lacak Pesanan — ${SITE_NAME}`,
    description: 'Pantau progres produksi pesanan Anda secara transparan menggunakan kode pesanan in.torma.',
  },
  '/masuk': {
    title: `Portal Klien — ${SITE_NAME}`,
    description: 'Masuk ke portal klien in.torma untuk melihat riwayat dan status pesanan Anda.',
    noindex: true,
  },
  '/portal': {
    title: `Portal Klien — ${SITE_NAME}`,
    description: 'Portal klien in.torma: riwayat pesanan, tagihan, dan progres produksi.',
    noindex: true,
  },
  '/download': {
    title: `Unduh Aplikasi — ${SITE_NAME}`,
    description: 'Pasang aplikasi in.torma di perangkat Anda untuk akses katalog dan pesanan yang lebih cepat.',
  },
  '/faq': {
    title: `Pertanyaan Umum — ${SITE_NAME}`,
    description: 'Jawaban seputar layanan, pembayaran, produksi, pengiriman, dan cara memesan di in.torma Studio.',
  },
  '/ulasan': {
    title: `Ulasan Klien — ${SITE_NAME}`,
    description: 'Ulasan terverifikasi dari klien in.torma yang pesanannya sudah selesai dan telah diperiksa admin.',
  },
  '/favorit': {
    title: `Favorit Saya — ${SITE_NAME}`,
    description: 'Layanan in.torma yang Anda simpan untuk dipesan atau dibandingkan nanti.',
    noindex: true,
  },
  '/admin': { title: `Pesanan — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/login': { title: `Masuk Admin — ${SITE_NAME}`, description: 'Masuk ke konsol admin in.torma.', noindex: true },
  '/admin/pesanan': { title: `Pesanan — Admin ${SITE_NAME}`, description: 'Kelola pesanan, status, dan pembayaran.', noindex: true },
  '/admin/layanan': { title: `Layanan — Admin ${SITE_NAME}`, description: 'Katalog, harga, dan opsi layanan.', noindex: true },
  '/admin/promo': { title: `Promo — Admin ${SITE_NAME}`, description: 'Kode promo dan batasannya.', noindex: true },
  '/admin/ulasan': { title: `Ulasan — Admin ${SITE_NAME}`, description: 'Moderasi ulasan klien.', noindex: true },
  '/admin/pelanggan': { title: `Pelanggan — Admin ${SITE_NAME}`, description: 'Basis pelanggan dan nilai pesanan.', noindex: true },
  '/admin/pembayaran': { title: `Pembayaran — Admin ${SITE_NAME}`, description: 'Verifikasi pembayaran dan tagihan.', noindex: true },
  '/admin/inventaris': { title: `Inventaris — Admin ${SITE_NAME}`, description: 'Stok bahan, mutasi, dan opname.', noindex: true },
  '/admin/pengadaan': { title: `Pengadaan — Admin ${SITE_NAME}`, description: 'Pemasok dan pesanan pembelian.', noindex: true },
  '/admin/analitik': { title: `Analitik — Admin ${SITE_NAME}`, description: 'Omzet, capaian, dan kinerja layanan.', noindex: true },
  '/admin/pengaturan': { title: `Pengaturan — Admin ${SITE_NAME}`, description: 'Pembayaran, integrasi, dan kata sandi.', noindex: true },
};

/** Rute dinamis: pola penerjemahan kode pesanan ada di sini. */
const DYNAMIC: Array<{ pattern: RegExp; meta: (kode: string) => RouteMeta }> = [
  {
    pattern: /^\/layanan\/([^/]+)$/,
    meta: () => ({
      title: `Detail Layanan — ${SITE_NAME}`,
      description: 'Spesifikasi, opsi, dan estimasi harga layanan in.torma.',
    }),
  },
  {
    pattern: /^\/lacak\/([A-Za-z0-9-]+)$/i,
    meta: (kode) => ({
      title: `Status Pesanan ${kode.toUpperCase()} — ${SITE_NAME}`,
      description: `Progres produksi pesanan ${kode.toUpperCase()} di in.torma Studio.`,
      noindex: true,
    }),
  },
  {
    pattern: /^\/nota\/([A-Za-z0-9-]+)$/i,
    meta: (kode) => ({
      title: `Nota Pesanan ${kode.toUpperCase()} — ${SITE_NAME}`,
      description: 'Nota pesanan in.torma.',
      noindex: true,
    }),
  },
];

/** Normalisasi input rute: buang query/hash, garis miring akhir, dan awalan '/'. */
function normalizePathname(pathname: string): string {
  let path = String(pathname || '/').split('?')[0].split('#')[0].trim();
  if (!path.startsWith('/')) path = '/' + path;
  // `%2D` adalah tanda hubung pada kode pesanan; nilai aslinya sebaiknya dipakai
  // agar pembandingan pola menjadi sederhana.
  try {
    path = decodeURI(path);
  } catch {
    // Biarkan apa adanya bila persen-encoding rusak.
  }
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

export function getRouteMeta(pathname: string): RouteMeta {
  const path = normalizePathname(pathname);
  // Kunci statis dibandingkan tanpa peduli huruf besar/kecil agar /FAQ tetap dikenali.
  const exact = STATIC_ROUTES[path] ?? Object.entries(STATIC_ROUTES).find(([key]) => key.toLowerCase() === path.toLowerCase())?.[1];
  if (exact) return exact;
  for (const entry of DYNAMIC) {
    const match = entry.pattern.exec(path);
    if (match) {
      const decoded = (() => {
        try {
          return decodeURIComponent(match[1]);
        } catch {
          return match[1];
        }
      })();
      return entry.meta(decoded);
    }
  }
  if (path.startsWith('/admin/')) {
    return { title: `Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true };
  }
  return NOT_FOUND_META;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyRouteMeta(pathname: string): void {
  const meta = getRouteMeta(pathname);
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  if (meta.noindex) upsertMeta('name', 'robots', 'noindex, nofollow');
  else document.head.querySelector('meta[name="robots"]')?.remove();
}