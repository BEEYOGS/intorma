import { normalizeWA } from "./format";

export const SITE_NAME = "in.torma";
export const TAGLINE = "DESAIN & CETAK TANPA RIBET";
export const CONTACT_EMAIL = "lucky77ag@gmail.com";

/**
 * Satu sumber URL kanonik. Alias lama sengaja tidak dihapus agar tautan,
 * wrapper terpasang, dan webhook lama tetap berfungsi; semua keluaran baru
 * memakai domain ini. Namespace `*.torma.vercel.app` milik akun lain, jadi
 * bentuk titik juga diabaikan walau masih tersimpan di environment lama.
 */
const CANONICAL_SITE_URL = "https://in-torma.vercel.app";
const LEGACY_SITE_URL = "https://intorma-psi.vercel.app";
const RESERVED_SITE_URL = "https://in.torma.vercel.app";
export function resolveSiteUrl(configured?: string): string {
  const value = configured?.trim().replace(/\/$/, "");
  return value && value !== LEGACY_SITE_URL && value !== RESERVED_SITE_URL
    ? value
    : CANONICAL_SITE_URL;
}
export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/**
 * Origin yang diperbolehkan untuk upload langsung ke Google Drive. Jangan
 * meneruskan header `Origin` sembarangan ke trusted URL Google.
 */
export function trustedUploadOrigin(value: string | null | undefined): string {
  const fallback = new URL(SITE_URL).origin;
  if (!value) return fallback;
  try {
    const given = new URL(value).origin;
    const allowed = new Set([fallback, new URL(LEGACY_SITE_URL).origin]);
    if (process.env.NODE_ENV !== "production") {
      allowed.add("http://localhost:3000");
      allowed.add("http://127.0.0.1:3000");
    }
    return allowed.has(given) ? given : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Nomor WhatsApp studio. Bisa diubah lewat NEXT_PUBLIC_WA_NUMBER tanpa
 * menyentuh kode: 0896..., 896..., atau +62 896... semuanya dinormalisasi.
 */
const configuredNumber = process.env.NEXT_PUBLIC_WA_NUMBER?.trim() || "6289617607952";
export const WA_NUMBER = normalizeWA(configuredNumber) || "6289617607952";

/** Link universal: di ponsel membuka aplikasi WhatsApp. */
export function waLink(text?: string): string {
  const base = `https://wa.me/${WA_NUMBER}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** Link desktop: langsung membuka chat di WhatsApp Web, tanpa halaman perantara. */
export function waWebLink(text?: string): string {
  const base = `https://web.whatsapp.com/send?phone=${WA_NUMBER}`;
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
}

/** Tampilan nomor yang enak dibaca, mis. +62 896-1760-7952. */
export const waDisplay = (() => {
  const n = WA_NUMBER;
  if (n.length < 8) return `+${n}`;
  return `+${n.slice(0, 2)} ${n.slice(2, 5)}-${n.slice(5, 9)}-${n.slice(9)}`;
})();
