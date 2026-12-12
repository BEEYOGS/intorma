"use client";

import { useState, useTransition } from "react";
import { PushNotificationControl } from "@/components/PushNotificationControl";
import { saveChatPreferences } from "@/app/chat-actions";
import type { NotificationPreferences } from "@/lib/notification-center";

/** Khusus sakelar boolean; `quietHours` (objek) punya form sendiri. */
type BoolPrefKey = "pushEnabled" | "chatPush" | "orderPush" | "showMessagePreview" | "announcementPush" | "securityPush";

/** Pengaturan notifikasi pelanggan: push perangkat + preferensi per kategori. */
export function CustomerNotificationSettings({
  publicKey,
  initial,
}: {
  publicKey: string;
  initial: NotificationPreferences;
}) {
  const [prefs, setPrefs] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const update = (key: BoolPrefKey, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    start(async () => {
      const result = await saveChatPreferences(next);
      setMessage(result.ok ? "Preferensi disimpan." : result.error);
    });
  };

  const rows: Array<{ key: BoolPrefKey; label: string; hint: string }> = [
    { key: "pushEnabled", label: "Notifikasi perangkat", hint: "Kirim ke notifikasi browser/HP." },
    { key: "chatPush", label: "Pesan baru dari tim", hint: "Balasan admin atas pertanyaanmu." },
    { key: "orderPush", label: "Status pesanan & pembayaran", hint: "Saat pesanan berubah status." },
  ];

  return (
    <div className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Notifikasi</p>
          <p className="mt-1 text-sm text-mute">Atur cara kami menghubungimu.</p>
        </div>
        <PushNotificationControl
          publicKey={publicKey}
          endpoint="/api/push/subscription"
          activeMessage="Notifikasi aktif di perangkat ini."
        />
      </div>

      <ul className="mt-4 divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3">
            <label htmlFor={`pref-${row.key}`} className="min-w-0">
              <span className="block text-sm">{row.label}</span>
              <span className="mt-0.5 block text-xs text-[var(--text-3)]">{row.hint}</span>
            </label>
            <input
              id={`pref-${row.key}`}
              type="checkbox"
              checked={prefs[row.key]}
              disabled={pending}
              onChange={(event) => update(row.key, event.target.checked)}
              className="h-5 w-5 shrink-0 accent-[var(--accent)]"
            />
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-[var(--text-3)]">
        {message}
      </p>
    </div>
  );
}
