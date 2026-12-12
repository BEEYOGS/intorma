"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { Check, CheckCheck, LoaderCircle, Trash2 } from "lucide-react";
import { archiveNotificationAction, markNotificationsReadAction } from "@/app/chat-actions";
import { NotificationEmptyState, NotificationRow, type NotificationItem } from "@/components/NotificationRow";
import { unreadAnnouncement, unreadBadge } from "@/lib/notification-center";

/**
 * Kotak masuk pelanggan. Status dibaca diperbarui optimistis di klien lalu
 * disinkronkan lewat server action; bila aksi gagal, daftar dikembalikan ke
 * keadaan sebelumnya supaya UI tidak pernah berbohong.
 */
export function NotificationInbox({ initial }: { initial: NotificationItem[] }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const unread = useMemo(() => items.filter((item) => !item.readAt).length, [items]);

  const markOne = useCallback((item: NotificationItem) => {
    if (item.readAt) return;
    const now = new Date().toISOString();
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, readAt: now } : row)));
    start(async () => {
      const result = await markNotificationsReadAction([item.id]).catch(() => ({ ok: false }));
      if (!result.ok) {
        setError("Gagal menyimpan status baca.");
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, readAt: null } : row)));
      }
    });
  }, []);

  const markAll = useCallback(() => {
    const previous = items;
    const now = new Date().toISOString();
    setError("");
    setItems((current) => current.map((row) => ({ ...row, readAt: row.readAt ?? now })));
    start(async () => {
      const result = await markNotificationsReadAction().catch(() => ({ ok: false }));
      if (!result.ok) {
        setError("Gagal menandai semua dibaca.");
        setItems(previous);
      }
    });
  }, [items]);

  const remove = useCallback((item: NotificationItem) => {
    const previous = items;
    setError("");
    setItems((current) => current.filter((row) => row.id !== item.id));
    start(async () => {
      const result = await archiveNotificationAction(item.id).catch(() => ({ ok: false }));
      if (!result.ok) {
        setError("Notifikasi gagal dihapus.");
        setItems(previous);
      }
    });
  }, [items]);

  if (!items.length) {
    return (
      <NotificationEmptyState message="Belum ada notifikasi. Update pesanan, pembayaran, dan balasan pesan akan muncul di sini." />
    );
  }

  return (
    <section aria-labelledby="inbox-heading">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--panel)] px-3 py-2 sm:px-4">
        <h2 id="inbox-heading" className="flex items-center gap-2 text-sm font-semibold">
          Kotak masuk
          {unread > 0 && (
            <span
              aria-hidden
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-2xs font-semibold text-white"
            >
              {unreadBadge(unread)}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-3">
          <p className="text-2xs text-[var(--text-3)]">{unread === 0 ? "Semua sudah dibaca" : ""}</p>
          <button
            type="button"
            onClick={markAll}
            disabled={pending || unread === 0}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--accent-2)] underline underline-offset-2 disabled:opacity-50"
          >
            {pending ? (
              <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck aria-hidden className="h-3.5 w-3.5" />
            )}
            Tandai semua dibaca
          </button>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {unreadAnnouncement(unread)}
      </p>
      {error && (
        <p role="alert" className="rounded-tag-sm border border-danger/35 bg-danger/[0.06] px-4 py-2 text-xs text-danger">
          {error}
        </p>
      )}
      <ul className="overflow-hidden rounded-b-[var(--radius-sharp)] border border-t-0 border-[var(--border)] bg-[var(--panel)]">
        {items.map((item) => (
          <NotificationRow
            key={item.id}
            item={item}
            onOpen={markOne}
            action={
              <div className="flex items-center gap-0.5 pr-1">
                {!item.readAt && (
                  <button
                    type="button"
                    onClick={() => markOne(item)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sharp)] text-[var(--text-3)] transition-colors hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
                    aria-label={`Tandai "${item.title}" sudah dibaca`}
                  >
                    <Check aria-hidden className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => remove(item)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sharp)] text-[var(--text-3)] transition-colors hover:bg-[var(--panel-2)] hover:text-danger"
                  aria-label={`Hapus notifikasi "${item.title}"`}
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                </button>
              </div>
            }
          />
        ))}
      </ul>
    </section>
  );
}
