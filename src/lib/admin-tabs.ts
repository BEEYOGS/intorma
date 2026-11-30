import { can, type Permission } from "./permissions";
import {
  BarChart3,
  ClipboardList,
  History,
  Layers3,
  MessageCircle,
  Settings2,
  ShieldCheck,
  Star,
  Tag,
  TerminalSquare,
  Wallet,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

/**
 * Nama ikon sengaja dipakai sebagai data, bukan komponen. AdminShell adalah
 * Server Component dan AdminBottomNav adalah Client Component; mengirim fungsi
 * ikon lintas boundary akan gagal di React Server Components.
 */
export const ADMIN_ICONS = {
  orders: ClipboardList,
  analytics: BarChart3,
  customers: UsersRound,
  services: Layers3,
  audit: History,
  payment_review: Wallet,
  reviews: Star,
  promo: Tag,
  notifications: MessageCircle,
  accounts: ShieldCheck,
  settings: Settings2,
  dev: TerminalSquare,
} as const satisfies Record<string, LucideIcon>;

export type AdminTab = keyof typeof ADMIN_ICONS;

export type AdminTabDefinition = {
  href: string;
  label: string;
  short: string;
  key: AdminTab;
};

export const adminTabs = [
  { href: "/admin", label: "Pesanan", short: "Pesanan", key: "orders" },
  { href: "/admin/analitik", label: "Analitik", short: "Analitik", key: "analytics" },
  { href: "/admin/pelanggan", label: "Pelanggan", short: "Pelanggan", key: "customers" },
  { href: "/admin/layanan", label: "Layanan & harga", short: "Layanan", key: "services" },
  { href: "/admin/audit", label: "Log aktivitas", short: "Audit", key: "audit" },
  { href: "/admin/pembayaran", label: "Review pembayaran", short: "Bayar", key: "payment_review" },
  { href: "/admin/ulasan", label: "Ulasan", short: "Ulasan", key: "reviews" },
  { href: "/admin/promo", label: "Promo", short: "Promo", key: "promo" },
  { href: "/admin/notifikasi", label: "Notifikasi", short: "WA", key: "notifications" },
  { href: "/admin/akun", label: "Akun admin", short: "Akun", key: "accounts" },
  { href: "/admin/pengaturan", label: "Pengaturan", short: "Setelan", key: "settings" },
  // Ditambahkan paling akhir: shortcut 1–5 memakai posisi array ini.
  { href: "/admin/dev", label: "intorma.dev", short: "Dev", key: "dev" },
] as const satisfies readonly AdminTabDefinition[];

export const TAB_PERMISSIONS: Record<AdminTab, Permission> = {
  orders: "orders.update",
  analytics: "reports.export",
  customers: "reports.export",
  services: "catalog.manage",
  audit: "reports.export",
  payment_review: "finance.manage",
  reviews: "reviews.moderate",
  promo: "promos.manage",
  notifications: "reminders.manage",
  accounts: "accounts.manage",
  settings: "settings.manage",
  dev: "dev.console",
};

/** Navigasi mengikuti izin, tapi keputusan akhir tetap di server action. */
export function visibleAdminTabs(role: string | null | undefined) {
  return adminTabs.filter((tab) => can(role, TAB_PERMISSIONS[tab.key]));
}

/** Maksimal lima destination di bar sesuai pedoman navigasi bawah platform. */
export const primaryAdminTabKeys = ["orders", "analytics", "customers", "services"] as const;
