import { can, type Permission } from "./permissions";
import {
  BarChart3,
  ClipboardList,
  History,
  Layers3,
  MessageCircle,
  MessagesSquare,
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
  messages: MessagesSquare,
  accounts: ShieldCheck,
  settings: Settings2,
  dev: TerminalSquare,
} as const satisfies Record<string, LucideIcon>;

export type AdminTab = keyof typeof ADMIN_ICONS;

/**
 * Dua belas tujuan tidak pernah ditampilkan sebagai satu deretan panjang.
 * Grup ini dipakai bersama oleh menu desktop dan sheet mobile supaya model
 * mentalnya sama di semua device.
 */
export const ADMIN_GROUPS = [
  { key: "operasional", label: "Operasional", hint: "Pesanan, pembayaran, pelanggan" },
  { key: "pertumbuhan", label: "Pertumbuhan", hint: "Analitik, ulasan, promo, notifikasi" },
  { key: "pengelolaan", label: "Pengelolaan", hint: "Katalog, akses, pengaturan, console" },
] as const satisfies readonly { key: string; label: string; hint: string }[];

export type AdminGroup = (typeof ADMIN_GROUPS)[number]["key"];

export type AdminTabDefinition = {
  href: string;
  label: string;
  short: string;
  key: AdminTab;
  group: AdminGroup;
};

export const adminTabs = [
  { href: "/admin", label: "Pesanan", short: "Pesanan", key: "orders", group: "operasional" },
  { href: "/admin/analitik", label: "Analitik", short: "Analitik", key: "analytics", group: "pertumbuhan" },
  { href: "/admin/pelanggan", label: "Pelanggan", short: "Pelanggan", key: "customers", group: "operasional" },
  { href: "/admin/layanan", label: "Layanan & harga", short: "Layanan", key: "services", group: "pengelolaan" },
  { href: "/admin/audit", label: "Log aktivitas", short: "Audit", key: "audit", group: "pertumbuhan" },
  {
    href: "/admin/pembayaran",
    label: "Review pembayaran",
    short: "Bayar",
    key: "payment_review",
    group: "operasional",
  },
  { href: "/admin/ulasan", label: "Ulasan", short: "Ulasan", key: "reviews", group: "pertumbuhan" },
  { href: "/admin/promo", label: "Promo", short: "Promo", key: "promo", group: "pertumbuhan" },
  { href: "/admin/notifikasi", label: "Notifikasi", short: "WA", key: "notifications", group: "pertumbuhan" },
  { href: "/admin/pesan", label: "Pesan pelanggan", short: "Pesan", key: "messages", group: "operasional" },
  { href: "/admin/akun", label: "Akun admin", short: "Akun", key: "accounts", group: "pengelolaan" },
  { href: "/admin/pengaturan", label: "Pengaturan", short: "Setelan", key: "settings", group: "pengelolaan" },
  // Ditambahkan paling akhir: shortcut 1–5 memakai posisi array ini.
  { href: "/admin/dev", label: "intorma.dev", short: "Dev", key: "dev", group: "pengelolaan" },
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
  // Halaman /admin/pesan memakai izin yang sama; kalau tab dan guard berbeda,
  // menu menampilkan tautan yang berujung redirect.
  messages: "orders.update",
  accounts: "accounts.manage",
  settings: "settings.manage",
  dev: "dev.console",
};

/** Navigasi mengikuti izin, tapi keputusan akhir tetap di server action. */
export function visibleAdminTabs(role: string | null | undefined) {
  return adminTabs.filter((tab) => can(role, TAB_PERMISSIONS[tab.key]));
}

/**
 * Empat tujuan paling sering dipakai tinggal di bar; sisanya masuk menu grup.
 * Bukan lima karena slot kelima sengaja dipakai tombol "Menu" yang konsisten.
 */
export const primaryAdminTabKeys = ["orders", "analytics", "customers", "services"] as const;

/** Grup hanya berisi tab yang memang terlihat oleh role yang sedang login. */
export function groupedAdminTabs(tabs: readonly AdminTabDefinition[]) {
  return ADMIN_GROUPS.map((group) => ({
    ...group,
    tabs: tabs.filter((tab) => tab.group === group.key),
  })).filter((group) => group.tabs.length > 0);
}
