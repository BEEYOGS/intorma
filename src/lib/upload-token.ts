import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// Token ringan untuk endpoint upload langsung. Tujuannya bukan menggantikan
// autentikasi, tapi mengikat upload ke akun atau sesi httpOnly yang benar-benar
// membuka halaman, sehingga token dari pengunjung lain tidak bisa dipakai ulang.
const TTL_MS = 6 * 60 * 60 * 1000;
const SESSION_CODE_PREFIX = "u";
const SESSION_TAG_BYTES = 4;

const secret = () => process.env.UPLOAD_TOKEN_SECRET || process.env.ADMIN_SECRET || "";

function signature(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export type UploadScope = {
  customerId?: number | null;
  sessionId?: string | null;
};

function payloadFor(expires: number, scope: UploadScope): string {
  return [
    "drive-upload",
    expires,
    scope.customerId ?? 0,
    scope.sessionId || "anonymous",
  ].join(":");
}

export function createUploadToken(scope: UploadScope = {}): string {
  if (!secret()) return "";
  const expires = Date.now() + TTL_MS;
  return `${expires}.${signature(payloadFor(expires, scope))}`;
}

/**
 * Token terikat akun yang membuka halaman dan cookie sesi httpOnly-nya. Token
 * yang dibuat untuk pelanggan/sesi A tidak bisa dipakai sesi B, termasuk untuk
 * pengunjung anonim yang tidak punya akun.
 */
export function verifyUploadToken(
  token: string | null | undefined,
  scope: UploadScope = {},
): boolean {
  if (!secret()) return false;
  if (!token) return false;
  const [expiresRaw, given] = token.split(".");
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  if (!given) return false;
  const expected = signature(payloadFor(expires, scope));
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tanda pendek dari sesi httpOnly, dipakai sebagai cap pada kode upload. */
export function sessionTag(sessionId: string): string {
  return createHmac("sha256", secret())
    .update(`upload-code:${sessionId}`)
    .digest("hex")
    .slice(0, SESSION_TAG_BYTES * 2);
}

/** Kode upload baru selalu diawali `u` agar mudah dibedakan dari kode lama. */
export function isSessionTaggedUploadCode(code: string): boolean {
  return new RegExp(`^${SESSION_CODE_PREFIX}[0-9a-f]{${SESSION_TAG_BYTES * 2 + 31}}$`).test(code);
}

export function isSessionUploadCode(code: string, sessionId: string | null): boolean {
  if (!sessionId || !isSessionTaggedUploadCode(code)) return false;
  return code.startsWith(`${SESSION_CODE_PREFIX}${sessionTag(sessionId)}`);
}

/** Kode acak dengan cap sesi; panjangnya tetap 40 karakter seperti kode lama. */
export function formatSessionUploadCode(sessionId: string): string {
  const random = (createHmac("sha256", sessionId)
    .update(`${Date.now()}:${randomUUID()}`)
    .digest("hex") + randomUUID().replace(/-/g, "")).slice(0, 31);
  return `${SESSION_CODE_PREFIX}${sessionTag(sessionId)}${random}`;
}
