"use client";

import { useState, useTransition } from "react";
import { saveAdminNotificationPreferences } from "@/app/notification-actions";
import { saveChatPreferences } from "@/app/chat-actions";
import type { NotificationPreferences, QuietHours } from "@/lib/notification-center";

/** Khusus sakelar boolean; jam tenang punya kontrolnya sendiri. */
type BoolPrefKey = "pushEnabled" | "chatPush" | "orderPush" | "showMessagePreview" | "announcementPush" | "securityPush";

/**
 * Preferensi notifikasi untuk admin maupun pelanggan. Id penerima tidak pernah
 * dikirim dari klien: server action menentukan pemilik dari sesi.
 */
export function NotificationPreferencesForm({
  initial,
  scope = "admin",
}: {
  initial: NotificationPreferences;
  scope?: "admin" | "customer";
}) {
  const [prefs, setPrefs] = useState(initial);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const idPrefix = scope === "admin" ? "admin-pref" : "cust-pref";

  const rows: Array<{ key: BoolPrefKey; label: string; hint: string }> = [
    {
      key: "pushEnabled",
      label: "Notifikasi perangkat",
      hint: scope === "admin" ? "Kirim ke notifikasi browser saat panel admin tertutup." : "Kirim ke notifikasi browser perangkat ini.",
    },
    {
      key: "chatPush",
      label: scope === "admin" ? "Pesan pelanggan" : "Balasan pesan",
      hint: "Berlaku untuk percakapan yang tidak dibisukan.",
    },
    {
      key: "orderPush",
      label: "Pesanan & pembayaran",
      hint: "Saat status pesanan atau pembayaran berubah.",
    },
  ];
  if (scope === "customer") {
    rows.push(
      {
        key: "announcementPush",
        label: "Pengumuman",
        hint: "Info layanan, jadwal libur, dan promo.",
      },
      {
        key: "showMessagePreview",
        label: "Tampilkan isi pesan",
        hint: "Matikan bila perangkat dipakai bersama; layar kunci hanya menampilkan “Pesan baru”.",
      },
    );
  }

  const update = (key: BoolPrefKey, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    save(next);
  };

  const save = (next: NotificationPreferences) => {
    start(async () => {
      const result =
        scope === "admin"
          ? await saveAdminNotificationPreferences(next)
          : await saveChatPreferences(next);
      setMessage(result.ok ? "Preferensi disimpan." : result.error);
    });
  };

  /** Jam tenang memakai zona waktu perangkat, bukan zona server. */
  const updateQuiet = (patch: Partial<QuietHours>) => {
    const current = prefs.quietHours ?? { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null };
    const next: NotificationPreferences = {
      ...prefs,
      quietHours: { ...current, ...patch, offsetMinutes: deviceOffsetMinutes() ?? current.offsetMinutes },
    };
    setPrefs(next);
    save(next);
  };
  const quiet = prefs.quietHours ?? { enabled: false, start: "22:00", end: "07:00", offsetMinutes: null };

  return (
    <section aria-labelledby={`${idPrefix}-title`} className="card p-4 sm:p-5">
      <h2 id={`${idPrefix}-title`} className="eyebrow">Preferensi</h2>
      <ul className="mt-3 divide-y divide-[var(--border)]">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-3">
            <label htmlFor={`${idPrefix}-${row.key}`} className="min-w-0">
              <span className="block text-sm">{row.label}</span>
              <span className="mt-0.5 block text-xs text-[var(--text-3)]">{row.hint}</span>
            </label>
            <input
              id={`${idPrefix}-${row.key}`}
              type="checkbox"
              checked={prefs[row.key]}
              disabled={pending}
              onChange={(event) => update(row.key, event.target.checked)}
              className="h-5 w-5 shrink-0 accent-[var(--accent)]"
            />
          </li>
        ))}
        {/* Jam tenang hanya relevan bagi pelanggan: admin perlu tetap terjaga
            saat pesanan/pembayaran masuk. */}
        {scope === "customer" && (
          <li className="py-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor={`${idPrefix}-quiet`} className="min-w-0">
                <span className="block text-sm">Jam tenang</span>
                <span className="mt-0.5 block text-xs text-[var(--text-3)]">
                  Senyapkan notifikasi di malam hari. Notifikasi tetap tersimpan di kotak masuk.
                </span>
              </label>
              <input
                id={`${idPrefix}-quiet`}
                type="checkbox"
                checked={quiet.enabled}
                disabled={pending}
                onChange={(event) => updateQuiet({ enabled: event.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--accent)]"
              />
            </div>
            {quiet.enabled && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label htmlFor={`${idPrefix}-quiet-start`} className="text-xs text-[var(--text-3)]">
                  Mulai
                </label>
                <input
                  id={`${idPrefix}-quiet-start`}
                  type="time"
                  value={quiet.start}
                  disabled={pending}
                  onChange={(event) => updateQuiet({ start: event.target.value })}
                  className="input min-h-9 w-28 py-1 text-sm"
                />
                <label htmlFor={`${idPrefix}-quiet-end`} className="text-xs text-[var(--text-3)]">
                  Selesai
                </label>
                <input
                  id={`${idPrefix}-quiet-end`}
                  type="time"
                  value={quiet.end}
                  disabled={pending}
                  onChange={(event) => updateQuiet({ end: event.target.value })}
                  className="input min-h-9 w-28 py-1 text-sm"
                />
              </div>
            )}
          </li>
        )}
      </ul>
      <p role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-[var(--text-3)]">
        {message}
      </p>
    </section>
  );
}

/** Offset zona waktu perangkat dalam menit (WIB = 420); null bila tak diketahui. */
function deviceOffsetMinutes(): number | null {
  if (typeof Date === "undefined") return null;
  const offset = -new Date().getTimezoneOffset();
  return Number.isFinite(offset) && Math.abs(offset) <= 840 ? offset : null;
}
