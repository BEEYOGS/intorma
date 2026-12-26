import type { MetadataRoute } from 'next';

const BASE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || process.env.VITE_SITE_URL || 'https://in-torma.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes = [
    '',
    '/katalog',
    '/kalkulator',
    '/order',
    '/lacak',
    '/portal',
    '/pesan',
    '/ulasan',
    '/faq',
    '/download',
    '/penawaran',
    '/ukuran',
    '/jam-buka',
    '/estimasi-kilat',
    '/loyalitas',
    '/pajak',
    '/preflight',
    '/paket',
    '/panduan-desain',
    '/merch',
    '/nota-ncr',
    '/alat',
    '/jadwal-ambil',
    '/referral',
    '/promo-musiman',
    '/penawaran-cepat',
    '/bandingkan-paket',
    '/rekomendasi',
  ];
  return routes.map((route) => ({
    url: `${BASE_URL.replace(/\/$/, '')}${route}`,
    lastModified: now,
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : 0.8,
  }));
}
