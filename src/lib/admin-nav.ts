/**
 * Daftar menu konsol. Urutan mengikuti alur kerja nyata studio: lihat kondisi
 * dulu, kerjakan antrean, lalu kelola operasional harian.
 */
import type { IconName } from './icon-names';

export type AdminNavKey =
  | 'owner'
  | 'orders'
  | 'services'
  | 'promos'
  | 'reviews'
  | 'customers'
  | 'payments'
  | 'inventory'
  | 'procurement'
  | 'analytics'
  | 'settings';

export interface AdminNavItem {
  key: AdminNavKey;
  href: string;
  label: string;
  group: string;
  icon: IconName;
  /** Kata kunci untuk palet perintah. */
  keywords: string[];
}

export const ADMIN_NAV_GROUPS = ['Ringkasan', 'Produksi', 'Pertumbuhan', 'Pengelolaan'] as const;
export const ADMIN_NAV: readonly AdminNavItem[] = [
  { key: 'owner', href: '/admin/pemilik', label: 'Ruang Pemilik', group: 'Ringkasan', icon: 'crown', keywords: ['owner', 'omzet', 'ringkasan', 'keputusan'] },
  { key: 'analytics', href: '/admin/analitik', label: 'Analitik', group: 'Ringkasan', icon: 'chart', keywords: ['laporan', 'statistik', 'kinerja'] },
  { key: 'orders', href: '/admin/pesanan', label: 'Pesanan', group: 'Produksi', icon: 'clipboard', keywords: ['order', 'antrean', 'status', 'produksi'] },
  { key: 'payments', href: '/admin/pembayaran', label: 'Pembayaran', group: 'Produksi', icon: 'wallet', keywords: ['bayar', 'midtrans', 'tagihan', 'verifikasi'] },
  { key: 'inventory', href: '/admin/inventaris', label: 'Inventaris', group: 'Produksi', icon: 'boxes', keywords: ['stok', 'bahan', 'gudang', 'opname'] },
  { key: 'procurement', href: '/admin/pengadaan', label: 'Pengadaan', group: 'Produksi', icon: 'cart', keywords: ['supplier', 'pembelian', 'po', 'restock'] },
  { key: 'services', href: '/admin/layanan', label: 'Layanan & Harga', group: 'Pertumbuhan', icon: 'layers', keywords: ['katalog', 'harga', 'opsi', 'layanan'] },
  { key: 'promos', href: '/admin/promo', label: 'Promo', group: 'Pertumbuhan', icon: 'tag', keywords: ['diskon', 'kupon'] },
  { key: 'reviews', href: '/admin/ulasan', label: 'Ulasan', group: 'Pertumbuhan', icon: 'quote', keywords: ['review', 'testimoni', 'moderasi'] },
  { key: 'customers', href: '/admin/pelanggan', label: 'Pelanggan', group: 'Pertumbuhan', icon: 'users', keywords: ['customer', 'klien', 'wa'] },
  { key: 'settings', href: '/admin/pengaturan', label: 'Pengaturan', group: 'Pengelolaan', icon: 'settings', keywords: ['config', 'integrasi', 'password', 'bank'] },
] as const;

export function findAdminNav(key: AdminNavKey): AdminNavItem {
  return ADMIN_NAV.find((item) => item.key === key)!;
}
