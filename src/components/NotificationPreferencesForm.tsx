"use client";

import { useState, useTransition } from "react";
import { saveAdminNotificationPreferences } from "@/app/notification-actions";
import type { NotificationPreferences } from "@/lib/notification-center";

/** Preferensi notifikasi admin. Id selalu dari sesi di sisi server. */
export function NotificationPreferencesForm({ initial }: { initial: NotificationPreferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const rows: Array<{ key: keyof NotificationPreferences; label: string; hint: string }> = [
    { key: "pushEnabled", label: "Notifikasi perangkat", hint: "Kirim ke notifikasi browser saat panel admin tertutup." },
    { key: "chatPush", label: "Pesan pelanggan", hint: "Berlaku untuk percakapan yang tidak dibisukan." },
    { key: "orderPush", label: "Pesanan & pembayaran", hint: "Saat status pesanan atau pembayaran berubah." },
  ];

  const update = (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    start(async () => {
      const result = await saveAdminNotificationPreferences(next);
      setMessage(result.ok ? "Preferensi disimpan." : result.error);
    });
  };

  return (
    <section aria-labelledby="notif-prefs" className="card p-4 sm:p-5">
      <h2 id="notif-prefs" className="eyebrow">Preferensi</h2>
      <ul className="mt-3 divide-y divide-[var(--border)]">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3">
            <label htmlFor={`admin-pref-${row.key}`} className="min-w-0">
              <span className="block text-sm">{row.label}</span>
              <span className="mt-0.5 block text-xs text-[var(--text-3)]">{row.hint}</span>
            </label>
            <input
              id={`admin-pref-${row.key}`}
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
    </section>
  );
}
