"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { Check, LoaderCircle } from "lucide-react";
import { markNotificationsReadAction } from "@/app/notification-actions";
import type { AppNotification } from "@/lib/notification-store";

const CATEGORY_LABEL: Record<string, string> = {
  chat: "Pesan",
  order: "Pesanan",
  payment: "Pembayaran",
  review: "Ulasan",
  system: "Sistem",
};

function when(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "";
  const minutes = Math.floor((Date.now() - time) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

/** Daftar notifikasi admin dengan aksi tandai-dibaca. */
export function UnreadNotificationList({ initial }: { initial: AppNotification[] }) {
  const [items, setItems] = useState(initial);
  const [pending, start] = useTransition();
  const unread = items.filter((item) => !item.readAt).length;

  const markAll = useCallback(() => {
    start(async () => {
      await markNotificationsReadAction();
      setItems((current) =>
        current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })),
      );
    });
  }, []);

  if (!items.length) {
    return (
      <p className="rounded-[var(--radius-sharp)] border border-dashed border-[var(--border)] p-8 text-center text-xs text-[var(--text-3)]">
        Belum ada notifikasi. Pesan pelanggan dan pembaruan pesanan akan muncul di sini.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--panel)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
        <p className="text-xs text-[var(--text-3)]">
          {unread > 0 ? `${unread} belum dibaca` : "Semua sudah dibaca"}
        </p>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAll}
            disabled={pending}
            className="inline-flex min-h-9 items-center gap-1 text-xs text-[var(--accent-2)] underline underline-offset-2 disabled:opacity-50"
          >
            {pending ? (
              <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
            ) : (
              <Check aria-hidden className="size-3.5" />
            )}
            Tandai semua dibaca
          </button>
        )}
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--panel-2)]"
            >
              <span
                aria-hidden
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  item.readAt ? "bg-transparent" : "bg-[var(--accent)]"
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate text-sm ${item.readAt ? "text-[var(--text-2)]" : "font-semibold"}`}>
                    {item.title}
                  </span>
                  <span className="shrink-0 text-2xs text-[var(--text-3)]">{when(item.createdAt)}</span>
                </span>
                {item.body && (
                  <span className="mt-0.5 block truncate text-xs text-[var(--text-3)]">{item.body}</span>
                )}
                <span className="mt-1 inline-block rounded border border-[var(--border)] px-1.5 py-0.5 text-2xs text-[var(--text-3)]">
                  {CATEGORY_LABEL[item.category] ?? "Sistem"}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
