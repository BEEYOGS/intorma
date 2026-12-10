"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, LoaderCircle } from "lucide-react";

type PushState = "checking" | "inactive" | "active" | "working" | "unsupported";

function applicationServerKey(value: string): ArrayBuffer {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const decoded = window.atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes.buffer;
}

async function sendSubscription(
  endpoint: string,
  method: "POST" | "DELETE",
  subscription: PushSubscription,
) {
  const response = await fetch(endpoint, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  const result = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(result?.error ?? "Pengaturan notifikasi gagal disimpan.");
}

export function PushNotificationControl({
  publicKey,
  endpoint = "/api/admin/push-subscriptions",
  activeMessage = "Notifikasi pesanan dan pembayaran aktif di perangkat ini.",
}: {
  publicKey: string;
  /** Admin dan pelanggan punya endpoint berbeda; id pemilik selalu dari sesi. */
  endpoint?: string;
  activeMessage?: string;
}) {
  const [state, setState] = useState<PushState>("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function readSubscription() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (active) setState(subscription ? "active" : "inactive");
      } catch {
        if (active) setState("unsupported");
      }
    }
    void readSubscription();
    return () => {
      active = false;
    };
  }, []);

  async function toggle() {
    setMessage("");
    setState("working");
    let newlyCreated: PushSubscription | null = null;
    try {
      if (!publicKey) throw new Error("Notifikasi belum dikonfigurasi di server.");
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) throw new Error("Buka in.torma lewat browser yang mendukung PWA, lalu coba lagi.");
      let subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await sendSubscription(endpoint, "DELETE", subscription);
        await subscription.unsubscribe();
        setState("inactive");
        setMessage("Notifikasi perangkat dinonaktifkan.");
        return;
      }
      if (Notification.permission === "denied") {
        throw new Error("Izin notifikasi diblokir browser. Ubah izin situs di pengaturan browser.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Izin notifikasi belum diberikan.");
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
      newlyCreated = subscription;
      await sendSubscription(endpoint, "POST", subscription);
      setState("active");
      setMessage(activeMessage);
    } catch (error) {
      if (newlyCreated) {
        try {
          await newlyCreated.unsubscribe();
        } catch (cleanupError) {
          console.error("failed to clean up unregistered push subscription", cleanupError);
        }
      }
      setState("inactive");
      setMessage(error instanceof Error ? error.message : "Notifikasi gagal diatur. Coba lagi.");
    }
  }

  const disabled = state === "checking" || state === "working" || state === "unsupported";
  const Icon = state === "active" ? BellRing : state === "unsupported" ? BellOff : Bell;
  const label =
    state === "working"
      ? "Menyimpan…"
      : state === "active"
        ? "Notifikasi aktif"
        : state === "unsupported"
          ? "Notifikasi tidak didukung"
          : "Aktifkan notifikasi";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-label={label}
        title={label}
        className={`btn btn-ghost !h-10 gap-1.5 !px-2.5 text-xs ${
          state === "active" ? "text-accent" : ""
        }`}
      >
        {state === "working" ? (
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
        ) : (
          <Icon aria-hidden className="size-4" />
        )}
        <span className="hidden xl:inline">{label}</span>
      </button>
      {message ? (
        <p
          role={message.includes("aktif") || message.includes("dinonaktifkan") ? "status" : "alert"}
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-tag border border-line bg-[var(--panel-2)] p-3 text-xs leading-5 text-[var(--text)] shadow-lg"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
