import type { ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Crown,
  Factory,
  FileSpreadsheet,
  FlaskConical,
  Layers3,
  LayoutGrid,
  Link2,
  MapPinned,
  MessageSquare,
  MessageSquareQuote,
  MessagesSquare,
  PenTool,
  Percent,
  QrCode,
  Settings2,
  Shirt,
  ShoppingCart,
  Sparkles,
  Sticker,
  Store,
  Tag,
  TrendingUp,
  UsersRound,
  Wallet,
  Wand2,
  Wrench,
  Zap,
} from '../ui/d2-icons';

export type AdminNavKey =
  | 'owner'
  | 'studio'
  | 'core-engine'
  | 'field'
  | 'tools'
  | 'stiker'
  | 'batch'
  | 'gambar'
  | 'data'
  | 'qr'
  | 'physics'
  | 'orders'
  | 'messages'
  | 'notifications'
  | 'analytics'
  | 'calendar'
  | 'services'
  | 'customers'
  | 'payments'
  | 'inventory'
  | 'vendors'
  | 'procurement'
  | 'promos'
  | 'reviews'
  | 'settings'
  | 'control-center'
  | 'hr'
  | 'absen'
  | 'receivables'
  | 'incidents'
  | 'aset-training'
  | 'rules-spk'
  | 'kasir'
  | 'hpp'
  | 'grosir'
  | 'imposisi'
  | 'sablon-uv'
  | 'signage-pro'
  | 'milestone-200'
  | 'autopilot'
  | 'engine'
  | 'keuangan'
  | 'target'
  | 'kalkulator-teknis'
  | 'katalog-cetak'
  | 'kertas'
  | 'mesin'
  | 'plotter'
  | 'shift'
  | 'template-wa'
  | 'wa-parser'
  | 'deadline'
  | 'wa-broadcast'
  | 'wa-inbox'
  | 'integrations'
  | 'system';

export interface AdminNavItem {
  key: AdminNavKey;
  href: string;
  label: string;
  group: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  /** Kata kunci untuk command palette. */
  keywords?: string[];
}

export const ADMIN_NAV_GROUPS = ['Pemilik', 'Produksi', 'Operasional', 'Pertumbuhan', 'Pengelolaan'] as const;
export type AdminNavGroup = (typeof ADMIN_NAV_GROUPS)[number];

/**
 * Empat halaman operasional harian yang tampil sebagai pill utama di puncak
 * sidebar (padanan "Beranda / Shorts" pada sidebar YouTube). Sisanya masuk ke
 * grup yang bisa dilipat di bawahnya. Urutan mengikuti bottom nav seluler.
 */
export const ADMIN_PRIMARY_NAV_KEYS = ['orders', 'payments', 'inventory', 'messages'] as const;

export interface AdminNavGroupMeta {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  /** Warna ikon grup (token tema agar kontras di terang & gelap). */
  color: string;
  /** Latar lembut di belakang ikon grup. */
  soft: string;
}

/**
 * Ikon + warna per grup. Sebagian grup memakai warna merek (seperti ikon
 * berwarna di sidebar YouTube), bukan semuanya monokrom.
 */
export const ADMIN_NAV_GROUP_META: Record<AdminNavGroup, AdminNavGroupMeta> = {
  Pemilik: {
    icon: Crown,
    color: 'var(--warning)',
    soft: 'color-mix(in srgb, var(--warning) 16%, transparent)',
  },
  Produksi: {
    icon: Factory,
    color: 'var(--accent)',
    soft: 'color-mix(in srgb, var(--accent) 16%, transparent)',
  },
  Operasional: {
    icon: ClipboardList,
    color: 'var(--info)',
    soft: 'color-mix(in srgb, var(--info) 16%, transparent)',
  },
  Pertumbuhan: {
    icon: TrendingUp,
    color: 'var(--success)',
    soft: 'color-mix(in srgb, var(--success) 16%, transparent)',
  },
  Pengelolaan: {
    icon: Settings2,
    color: 'var(--text-secondary)',
    soft: 'color-mix(in srgb, var(--text-secondary) 14%, transparent)',
  },
};

export const ADMIN_NAV: readonly AdminNavItem[] = [
  {
    key: 'owner',
    href: '/admin/pemilik',
    label: 'Ruang Pemilik',
    group: 'Pemilik',
    icon: Crown,
    keywords: ['yogi', 'owner', 'omzet', 'ringkasan', 'keputusan'],
  },
  {
    key: 'autopilot',
    href: '/admin/autopilot',
    label: 'Autopilot v2',
    group: 'Pemilik',
    icon: Sparkles,
    keywords: ['autopilot', 'sla', 'rfm', 'margin', 'digest', 'kapasitas'],
  },
  {
    key: 'milestone-200',
    href: '/admin/milestone-200',
    label: 'Wave 200 Hub',
    group: 'Pemilik',
    icon: Crown,
    keywords: ['wave', '200', 'event bus', 'negosiasi', 'lead scoring', 'runway'],
  },
  {
    key: 'engine',
    href: '/admin/engine',
    label: 'High Engine',
    group: 'Pemilik',
    icon: Zap,
    keywords: ['high engine', 'skor', 'otomasi', 'analitik'],
  },
  {
    key: 'keuangan',
    href: '/admin/keuangan',
    label: 'Keuangan',
    group: 'Pemilik',
    icon: BarChart3,
    keywords: ['keuangan', 'kas', 'kesehatan', 'stok', 'margin'],
  },
  {
    key: 'target',
    href: '/admin/target',
    label: 'Target BEP',
    group: 'Pemilik',
    icon: TrendingUp,
    keywords: ['target', 'bep', 'break even', 'omzet', 'profit'],
  },
  {
    key: 'studio',
    href: '/admin/studio',
    label: 'Studio & SPK',
    group: 'Produksi',
    icon: PenTool,
    keywords: ['spk', 'desainer', 'verifikasi', 'folder', 'brief'],
  },
  {
    key: 'core-engine',
    href: '/admin/core-engine',
    label: 'Lab Warna',
    group: 'Produksi',
    icon: Zap,
    keywords: ['core engine', 'culori', 'oklch', 'delta-e', 'gamut', 'cmyk', 'quote', 'readiness', 'upsell'],
  },
  {
    key: 'field',
    href: '/admin/lapangan',
    label: 'Tim Lapangan',
    group: 'Produksi',
    icon: MapPinned,
    keywords: ['instalasi', 'survey', 'kru', 'jadwal', 'lapangan'],
  },
  {
    key: 'tools',
    href: '/admin/tools',
    label: 'Alat Desainer',
    group: 'Produksi',
    icon: Wrench,
    keywords: ['desain', 'imposition', 'dpi', 'mata ayam'],
  },
  {
    key: 'stiker',
    href: '/admin/stiker',
    label: 'Alat Stiker',
    group: 'Produksi',
    icon: Sticker,
    keywords: ['stiker', 'nama', 'undangan', 'label', 'pdf', 'corel', 'excel', 'xlsx', 'price tag'],
  },
  {
    key: 'batch',
    href: '/admin/batch',
    label: 'Batch Jersey',
    group: 'Produksi',
    icon: Shirt,
    keywords: ['jersey', 'plugjrsy', 'napung', 'nopung', 'id card', 'roster', 'csv', 'excel', 'batch'],
  },
  {
    key: 'gambar',
    href: '/admin/gambar',
    label: 'Alat Gambar',
    group: 'Produksi',
    icon: Wand2,
    keywords: ['gambar', 'foto', 'hapus latar', 'remove bg', 'enhance', 'tingkatkan', 'mockup', 'background'],
  },
  {
    key: 'data',
    href: '/admin/konversi-data',
    label: 'Konversi Data',
    group: 'Produksi',
    icon: FileSpreadsheet,
    keywords: ['konversi', 'data', 'excel', 'xlsx', 'csv', 'json', 'html', 'markdown', 'tabel', 'import'],
  },
  {
    key: 'qr',
    href: '/admin/qr',
    label: 'QR & Barcode',
    group: 'Produksi',
    icon: QrCode,
    keywords: ['qr', 'barcode', 'code 128', 'presensi', 'label', 'undangan', 'sku'],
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
    key: 'hpp',
    href: '/admin/hpp',
    label: 'Kalkulator HPP',
    group: 'Produksi',
    icon: Percent,
    keywords: ['hpp', 'margin', 'laba', 'modal', 'harga jual'],
  },
  {
    key: 'grosir',
    href: '/admin/grosir',
    label: 'Kalkulator Grosir',
    group: 'Produksi',
    icon: Tag,
    keywords: ['grosir', 'diskon', 'kuantitas', 'finishing', 'mata ayam', 'tinta'],
  },
  {
    key: 'imposisi',
    href: '/admin/imposisi',
    label: 'Imposisi & Roll',
    group: 'Produksi',
    icon: LayoutGrid,
    keywords: ['imposisi', 'a3', 'a4', 'roll', 'cmyk', 'waste'],
  },
  {
    key: 'sablon-uv',
    href: '/admin/sablon-uv',
    label: 'Sablon, DTF & UV',
    group: 'Produksi',
    icon: Shirt,
    keywords: ['sablon', 'dtf', 'uv', 'flatbed', 'standing banner', 'roll-up'],
  },
  {
    key: 'signage-pro',
    href: '/admin/signage-pro',
    label: 'Signage & Lembur',
    group: 'Produksi',
    icon: Calculator,
    keywords: ['signage', 'neon flex', 'car wrap', 'plakat', 'jersey', 'lembur'],
  },
  {
    key: 'kalkulator-teknis',
    href: '/admin/kalkulator-teknis',
    label: 'Kalkulator Teknis',
    group: 'Produksi',
    icon: Calculator,
    keywords: ['teknis', 'gramatur', 'gsm', 'ppi', 'resolusi', 'skala'],
  },
  {
    key: 'katalog-cetak',
    href: '/admin/katalog-cetak',
    label: 'Produk & Pajak',
    group: 'Produksi',
    icon: FileSpreadsheet,
    keywords: ['produk', 'komersial', 'pajak', 'ppn', 'pph'],
  },
  {
    key: 'kertas',
    href: '/admin/kertas',
    label: 'Offset & Merch',
    group: 'Produksi',
    icon: Layers3,
    keywords: ['kertas', 'offset', 'merch', 'plano', 'potong'],
  },
  {
    key: 'mesin',
    href: '/admin/mesin',
    label: 'Biaya Mesin',
    group: 'Produksi',
    icon: Factory,
    keywords: ['mesin', 'prioritas', 'penyusutan', 'listrik', 'tarif'],
  },
  {
    key: 'plotter',
    href: '/admin/plotter',
    label: 'Plotter & ICC',
    group: 'Produksi',
    icon: Settings2,
    keywords: ['plotter', 'icc', 'profil', 'tag', 'spk', 'potong'],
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
    key: 'messages',
    href: '/admin/pesan',
    label: 'Pesan pelanggan',
    group: 'Operasional',
    icon: MessagesSquare,
    keywords: ['chat', 'pesan', 'inbox', 'percakapan', 'balas'],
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
    key: 'kasir',
    href: '/admin/kasir',
    label: 'Tutup Kasir & QC',
    group: 'Operasional',
    icon: CheckSquare,
    keywords: ['kasir', 'laci', 'qc', 'checklist', 'sisa roll', 'promo'],
  },
  {
    key: 'shift',
    href: '/admin/shift',
    label: 'Checklist Shift',
    group: 'Operasional',
    icon: ClipboardList,
    keywords: ['shift', 'buka', 'tutup', 'checklist', 'harian'],
  },
  {
    key: 'template-wa',
    href: '/admin/template-wa',
    label: 'Template WA',
    group: 'Operasional',
    icon: MessageSquare,
    keywords: ['template', 'wa', 'whatsapp', 'balasan', 'cepat'],
  },
  {
    key: 'wa-parser',
    href: '/admin/wa-parser',
    label: 'Parser Order WA',
    group: 'Operasional',
    icon: MessagesSquare,
    keywords: ['parser', 'order', 'wa', 'whatsapp', 'ekstrak'],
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
    key: 'vendors',
    href: '/admin/vendor',
    label: 'Vendor & Bahan',
    group: 'Operasional',
    icon: Store,
    keywords: ['vendor', 'pemasok', 'bahan', 'toko', 'restock', 'kontak'],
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
    key: 'notifications',
    href: '/admin/notifikasi',
    label: 'Notifikasi',
    group: 'Operasional',
    icon: Bell,
    keywords: ['notifikasi', 'lonceng', 'pemberitahuan', 'inbox', 'unread'],
  },
  {
    key: 'analytics',
    href: '/admin/analitik',
    label: 'Analitik',
    group: 'Pertumbuhan',
    icon: BarChart3,
    keywords: ['laporan', 'omzet', 'statistik'],
  },
  {
    key: 'deadline',
    href: '/admin/deadline',
    label: 'Radar Deadline',
    group: 'Operasional',
    icon: CalendarDays,
    keywords: ['sla', 'deadline', 'telat', 'overdue', 'tenggat'],
  },
  {
    key: 'wa-inbox',
    href: '/admin/wa-inbox',
    label: 'WA GoWA Live',
    group: 'Operasional',
    icon: MessagesSquare,
    keywords: ['whatsapp', 'gowa', 'inbox', 'live', 'chat'],
  },
  {
    key: 'wa-broadcast',
    href: '/admin/wa-broadcast',
    label: 'Broadcast WA',
    group: 'Pertumbuhan',
    icon: MessageSquare,
    keywords: ['broadcast', 'wa', 'whatsapp', 'gowa', 'kirim massal'],
  },
  {
    key: 'calendar',
    href: '/admin/kalender',
    label: 'Kalender Kampanye',
    group: 'Pertumbuhan',
    icon: CalendarDays,
    keywords: ['kalender', 'libur', 'lebaran', 'hut ri', 'kampanye', 'event'],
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
    key: 'control-center',
    href: '/admin/pengaturan/control-center',
    label: 'Control Center',
    group: 'Pengelolaan',
    icon: Crown,
    keywords: ['owner', 'kebijakan', 'umk', 'payroll', 'versi', 'rollback'],
  },
  {
    key: 'absen',
    href: '/admin/absen',
    label: 'Absen Saya',
    group: 'Operasional',
    icon: UsersRound,
    keywords: ['absen', 'absensi', 'masuk', 'pulang', 'hadir', 'shift'],
  },
  {
    key: 'hr',
    href: '/admin/hr',
    label: 'HR & Payroll',
    group: 'Operasional',
    icon: UsersRound,
    keywords: ['karyawan', 'absensi', 'lembur', 'gaji', 'umk'],
  },
  {
    key: 'receivables',
    href: '/admin/penagihan',
    label: 'Piutang & Tagihan',
    group: 'Operasional',
    icon: Wallet,
    keywords: ['ar', 'piutang', 'overdue', 'tagihan', 'janji bayar'],
  },
  {
    key: 'aset-training',
    href: '/admin/aset-training',
    label: 'Kas & Aset',
    group: 'Operasional',
    icon: Boxes,
    keywords: ['kas', 'mesin', 'maintenance', 'reservasi', 'training'],
  },
  {
    key: 'rules-spk',
    href: '/admin/rules-spk',
    label: 'Multi-SPK & Rules',
    group: 'Pengelolaan',
    icon: Layers3,
    keywords: ['spk', 'multi-item', 'custom field', 'rule', 'otomasi'],
  },
  {
    key: 'incidents',
    href: '/admin/insiden',
    label: 'Insiden & Masalah',
    group: 'Pengelolaan',
    icon: Activity,
    keywords: ['error', 'bug', 'insiden', 'p0', 'p1'],
  },
  {
    key: 'integrations',
    href: '/admin/integrations',
    label: 'Integrasi & API',
    group: 'Pengelolaan',
    icon: Link2,
    keywords: ['api', 'gateway', 'webhook', 'midtrans', 'gowa', 'whatsapp', 'biteship', 'resend', 'r2', 'ocr', 'sentry'],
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
