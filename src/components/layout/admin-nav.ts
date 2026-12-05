import type { ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  Boxes,
  ClipboardList,
  FlaskConical,
  Layers3,
  MessageSquareQuote,
  Settings2,
  ShoppingCart,
  Tag,
  UsersRound,
  Wallet,
  Wrench,
} from 'lucide-react';

export type AdminNavKey =
  | 'tools'
  | 'physics'
  | 'orders'
  | 'analytics'
  | 'services'
  | 'customers'
  | 'payments'
  | 'inventory'
  | 'procurement'
  | 'promos'
  | 'reviews'
  | 'settings'
  | 'system';

export interface AdminNavItem {
  key: AdminNavKey;
  href: string;
  label: string;
  group: string;
  icon: ComponentType<{ className?: string }>;
  /** Kata kunci untuk command palette. */
  keywords?: string[];
}

export const ADMIN_NAV_GROUPS = ['Produksi', 'Operasional', 'Pertumbuhan', 'Pengelolaan'] as const;

export const ADMIN_NAV: readonly AdminNavItem[] = [
  {
    key: 'tools',
    href: '/admin/tools',
    label: 'Studio Desain',
    group: 'Produksi',
    icon: Wrench,
    keywords: ['desain', 'imposition', 'dpi', 'mata ayam'],
  },
  {
    key: 'physics',
    href: '/admin/fisika',
    label: 'Lab Fisika Cetak',
    group: 'Produksi',
    icon: FlaskConical,
    keywords: ['fisika', 'kertas', 'gulungan', 'tinta', 'kering', 'kaliber'],
  },
  {
    key: 'orders',
    href: '/admin',
    label: 'Pesanan',
    group: 'Operasional',
    icon: ClipboardList,
    keywords: ['order', 'antrean', 'kanban'],
  },
  {
    key: 'payments',
    href: '/admin/pembayaran',
    label: 'Pembayaran',
    group: 'Operasional',
    icon: Wallet,
    keywords: ['bayar', 'midtrans', 'invoice'],
  },
  {
    key: 'inventory',
    href: '/admin/inventaris',
    label: 'Inventaris',
    group: 'Operasional',
    icon: Boxes,
    keywords: ['stok', 'bahan', 'gudang'],
  },
  {
    key: 'procurement',
    href: '/admin/pengadaan',
    label: 'Pengadaan',
    group: 'Operasional',
    icon: ShoppingCart,
    keywords: ['supplier', 'pembelian', 'po'],
  },
  {
    key: 'customers',
    href: '/admin/pelanggan',
    label: 'Pelanggan',
    group: 'Operasional',
    icon: UsersRound,
    keywords: ['customer', 'klien', 'wa'],
  },
  {
    key: 'analytics',
    href: '/admin/analitik',
    label: 'Laporan & Analitik',
    group: 'Pertumbuhan',
    icon: BarChart3,
    keywords: ['laporan', 'omzet', 'statistik'],
  },
  {
    key: 'promos',
    href: '/admin/promo',
    label: 'Promo',
    group: 'Pertumbuhan',
    icon: Tag,
    keywords: ['diskon', 'kupon'],
  },
  {
    key: 'reviews',
    href: '/admin/ulasan',
    label: 'Ulasan',
    group: 'Pertumbuhan',
    icon: MessageSquareQuote,
    keywords: ['review', 'testimoni'],
  },
  {
    key: 'services',
    href: '/admin/layanan',
    label: 'Layanan & Harga',
    group: 'Pengelolaan',
    icon: Layers3,
    keywords: ['katalog', 'harga', 'layanan'],
  },
  {
    key: 'settings',
    href: '/admin/pengaturan',
    label: 'Pengaturan',
    group: 'Pengelolaan',
    icon: Settings2,
    keywords: ['setting', 'config', 'integrasi', 'password'],
  },
  {
    key: 'system',
    href: '/admin/sistem',
    label: 'Sistem & Kapasitas',
    group: 'Pengelolaan',
    icon: Activity,
    keywords: ['health', 'status', 'cache', 'server', 'antrean'],
  },
] as const;
