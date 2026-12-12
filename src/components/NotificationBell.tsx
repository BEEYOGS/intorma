"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { unreadAnnouncement, unreadBadge, type NotificationCategory } from "@/lib/notification-center";

/**
 * Lonceng notifikasi. Membaca jumlah unread lewat endpoint yang sama dengan
 * chat agar hanya ada satu jalur polling.
 */

type NotificationItem = {
  id: number;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt: string | null;
};

const POLL_MS = 30_000;

export function NotificationBell({
  initialUnread = 0,
  inboxHref = "/admin/notifikasi",
}: {
  initialUnread?: number;
  /** Halaman daftar lengkap; berbeda untuk admin dan pelanggan. */
  inboxHref?: string;
}) {
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const refresh = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    try {
      const response = await fetch("/api/chat", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const payload = (await response.json()) as { notifications?: NotificationItem[]; unreadNotifications?: number };
      setItems(payload.notifications ?? []);
      setUnread(Math.max(0, Number(payload.unreadNotifications ?? 0)));
    } catch {
      // Offline: biarkan angka terakhir tampil daripada menampilkan kesalahan.
    }
  }, []);

  useEffect(() => {
    // setTimeout berantai, bukan setInterval: polling benar-benar berhenti saat
    // tab tersembunyi dan langsung menyegarkan saat tab kembali terlihat.
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      timer = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document === "undefined" || document.visibilityState === "visible") await refresh();
        if (!cancelled) schedule();
      }, POLL_MS);
    };
    schedule();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // Escape menutup panel; klik di luar juga menutup.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const openPanel = async () => {
    setOpen((value) => !value);
    setLoading(true);
    await refresh();
    setLoading(false);
  };

  const markAllRead = async () => {
    try {
      await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read" }),
      });
      setUnread(0);
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    } catch {
      // Diamkan: angka unread akan tersinkron pada polling berikutnya.
    }
  };

  const badge = unreadBadge(unread);

  return (
    <div className="relative" ref={panelRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => void openPanel()}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread > 0 ? `Notifikasi, ${unreadAnnouncement(unread)}` : "Notifikasi"}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sharp)] text-[var(--text-3)] transition-colors hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
      >
        <Bell aria-hidden className="h-4 w-4" />
        {badge && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-2xs font-semibold leading-none text-white"
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pusat notifikasi"
          className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--panel)] shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
            <p className="eyebrow">Notifikasi</p>
            {unread > 0 && (
              <button type="button" onClick={() => void markAllRead()} className="text-2xs text-[var(--accent-2)] underline underline-offset-2">
                Tandai dibaca
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {loading && items.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-[var(--text-3)]">Memuat…</p>
            )}
            {!loading && items.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-[var(--text-3)]">Belum ada notifikasi.</p>
            )}
            <ul>
              {items.map((item) => (
                <li key={item.id} className="border-b border-[var(--border)] last:border-0">
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="block px-3 py-2.5 transition-colors hover:bg-[var(--panel-2)]"
                  >
                    <span className="flex items-start gap-2">
                      {!item.readAt && (
                        <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                      )}
                      <span className="min-w-0">
                        <span className={`block truncate text-xs ${item.readAt ? "text-[var(--text-2)]" : "font-semibold"}`}>
                          {item.title}
                        </span>
                        {item.body && (
                          <span className="mt-0.5 block line-clamp-2 text-2xs leading-4 text-[var(--text-3)]">
                            {item.body}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[var(--border)] px-3 py-2">
            <Link
              href={inboxHref}
              onClick={() => setOpen(false)}
              className="block text-center text-2xs text-[var(--accent-2)] underline underline-offset-2"
            >
              {inboxHref === "/akun/notifikasi" ? "Buka semua notifikasi" : "Buka pusat notifikasi"}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
