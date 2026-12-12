"use client";

import Link from "next/link";
import { Bell, CreditCard, Megaphone, MessageSquare, Package, ShieldAlert, Star } from "lucide-react";
import { categoryLabel, isNotificationCategory, type NotificationCategory } from "@/lib/notification-center";

export type NotificationItem = {
  id: number;
  category: string;
  title: string;
  body: string | null;
  href: string;
  createdAt: string;
  readAt: string | null;
};

const ICONS: Record<NotificationCategory, typeof Bell> = {
  chat: MessageSquare,
  order: Package,
  payment: CreditCard,
  review: Star,
  announcement: Megaphone,
  security: ShieldAlert,
  system: Bell,
};

export function relativeTime(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "";
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("id-ID", { day: "numeric", month: "short" })
    : "";
}

/**
 * Satu baris notifikasi. Target sentuh 56px, status belum-dibaca ditandai dua
 * kali (titik + teks khusus pembaca layar) supaya tidak bergantung warna saja.
 */
export function NotificationRow({
  item,
  onOpen,
  action,
}: {
  item: NotificationItem;
  /** Dipanggil saat tautan dibuka; tidak memblokir navigasi. */
  onOpen?: (item: NotificationItem) => void;
  /** Aksi tambahan di sisi kanan, mis. tombol hapus. */
  action?: React.ReactNode;
}) {
  const category: NotificationCategory = isNotificationCategory(item.category) ? item.category : "system";
  const Icon = ICONS[category];
  const unread = !item.readAt;
  return (
    <li className="flex items-stretch border-b border-[var(--border)] last:border-b-0">
      <Link
        href={item.href}
        onClick={() => onOpen?.(item)}
        className="flex min-h-14 flex-1 items-start gap-3 px-3 py-3 transition-colors hover:bg-[var(--panel-2)] focus-visible:bg-[var(--panel-2)] sm:px-4"
      >
        <span
          aria-hidden
          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sharp)] border ${
            unread
              ? "border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-2)]"
              : "border-[var(--border)] text-[var(--text-3)]"
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${unread ? "font-semibold" : "text-[var(--text-2)]"}`}>
              {item.title}
            </span>
            <span className="shrink-0 text-2xs text-[var(--text-3)]" title={new Date(item.createdAt).toLocaleString("id-ID")}>
              {relativeTime(item.createdAt)}
            </span>
          </span>
          {item.body && (
            <span className="mt-0.5 block line-clamp-2 text-xs leading-5 text-[var(--text-3)]">{item.body}</span>
          )}
          <span className="mt-1 inline-flex items-center gap-1.5 text-2xs text-[var(--text-3)]">
            {categoryLabel(category)}
            {unread && (
              <span className="inline-flex items-center gap-1 text-[var(--accent-2)]">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
                <span className="sr-only">Belum dibaca</span>
              </span>
            )}
          </span>
        </span>
      </Link>
      {action && <div className="flex items-center pr-1">{action}</div>}
    </li>
  );
}

export function NotificationEmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-[var(--radius-sharp)] border border-dashed border-[var(--border)] p-8 text-center">
      <Bell aria-hidden className="mx-auto h-5 w-5 text-[var(--text-3)]" />
      <p className="mt-2 text-xs leading-5 text-[var(--text-3)]">{message}</p>
    </div>
  );
}
