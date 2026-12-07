import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Sesi anonim untuk upload langsung. Cookie httpOnly ini tidak bisa dibaca JS,
 * jadi token upload tidak bisa dipindah ke pengunjung lain hanya dengan
 * menyalin header dari halaman order.
 */
export const UPLOAD_SESSION_COOKIE = "intorma_upload_session";
export const UPLOAD_SESSION_MAX_AGE = 6 * 60 * 60;

const secret = () => process.env.UPLOAD_TOKEN_SECRET || process.env.ADMIN_SECRET || "";

function signature(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function createValue(): { value: string; id: string } {
  const expires = Date.now() + UPLOAD_SESSION_MAX_AGE * 1000;
  const id = randomBytes(16).toString("hex");
  const payload = `upload-session:${expires}:${id}`;
  return { value: `${expires}.${id}.${signature(payload)}`, id };
}

export function parseUploadSession(value: string | null | undefined): string | null {
  if (!value || !secret()) return null;
  const [expiresRaw, id, given] = value.split(".");
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return null;
  if (!/^[0-9a-f]{32}$/.test(id ?? "") || !given) return null;
  const expected = signature(`upload-session:${expires}:${id}`);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

/** Dipakai server action/route handler; tidak pernah menulis dari Server Component. */
export async function readUploadSessionId(): Promise<string | null> {
  const store = await cookies();
  return parseUploadSession(store.get(UPLOAD_SESSION_COOKIE)?.value);
}

export async function ensureUploadSessionId(): Promise<string> {
  const store = await cookies();
  const existing = parseUploadSession(store.get(UPLOAD_SESSION_COOKIE)?.value);
  if (existing) return existing;
  const { value, id } = createValue();
  store.set(UPLOAD_SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: UPLOAD_SESSION_MAX_AGE,
    path: "/",
  });
  return id;
}
