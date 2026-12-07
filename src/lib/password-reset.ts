import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

/**
 * Reset password tanpa tabel baru: kode OTP tidak pernah disimpan plaintext.
 * Cookie httpOnly membawa payload bertanda tangan yang berisi hash kode + salt;
 * pemakai menerima kode lewat WhatsApp, lalu menukarnya di server.
 *
 * Token sekali pakai dicatat di auth_rate_limits (kunci unik yang sudah ada),
 * sehingga replay tidak mungkin walaupun cookie lama dipulihkan.
 */

export const RESET_COOKIE = "int_reset";
export const RESET_TTL_MS = 10 * 60_000;
export const RESET_CODE_LENGTH = 6;
const MAX_TOKEN_LENGTH = 2048;

type ResetPayload = {
  v: 1;
  id: number;
  exp: number;
  hint: string;
  salt: string;
  codeHash: string;
};

export type ResetVerification =
  | { ok: true; id: number; tokenHash: string }
  | { ok: false; reason: "invalid" | "expired" | "code" };

function secret(): string {
  return process.env.CUSTOMER_SECRET || process.env.ADMIN_SECRET || "";
}

function sha(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function b64url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function fromB64url(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

function equalText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Tanda tangan password aktual membuat token lama mati setelah password berubah. */
export function passwordHint(passwordHash: string): string {
  return sha(`reset:${passwordHash}`).slice(0, 16);
}

export function issueResetToken(
  customerId: number,
  passwordHash: string,
  now = Date.now(),
): { token: string; code: string; tokenHash: string } {
  if (!secret()) throw new Error("Secret reset password belum dikonfigurasi.");
  if (!Number.isSafeInteger(customerId) || customerId <= 0) {
    throw new Error("Id pelanggan tidak valid.");
  }

  const code = String(randomInt(0, 1_000_000)).padStart(RESET_CODE_LENGTH, "0");
  const salt = randomBytes(16).toString("hex");
  const payload: ResetPayload = {
    v: 1,
    id: customerId,
    exp: now + RESET_TTL_MS,
    hint: passwordHint(passwordHash),
    salt,
    codeHash: sha(`${secret()}:${salt}:${code}`),
  };
  const data = b64url(JSON.stringify(payload));
  const token = `v1.${data}.${sign(data)}`;
  return { token, code, tokenHash: sha(token) };
}

export function verifyResetToken(
  token: string,
  passwordHash: string,
  submittedCode: string,
  now = Date.now(),
): ResetVerification {
  if (!secret() || !token || token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "invalid" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return { ok: false, reason: "invalid" };

  const [, data, signature] = parts;
  if (!equalText(signature, sign(data))) return { ok: false, reason: "invalid" };

  let payload: ResetPayload;
  try {
    payload = JSON.parse(fromB64url(data)) as ResetPayload;
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (
    payload?.v !== 1 ||
    !Number.isSafeInteger(payload.id) ||
    payload.id <= 0 ||
    !Number.isFinite(payload.exp) ||
    typeof payload.hint !== "string" ||
    typeof payload.salt !== "string" ||
    typeof payload.codeHash !== "string" ||
    !/^[0-9a-f]{32}$/i.test(payload.salt) ||
    !/^[0-9a-f]{64}$/i.test(payload.codeHash)
  ) {
    return { ok: false, reason: "invalid" };
  }
  if (payload.exp <= now) return { ok: false, reason: "expired" };
  if (!equalText(payload.hint, passwordHint(passwordHash))) return { ok: false, reason: "invalid" };

  const code = String(submittedCode ?? "").trim();
  if (!new RegExp(`^\\d{${RESET_CODE_LENGTH}}$`).test(code)) return { ok: false, reason: "code" };
  const candidate = sha(`${secret()}:${payload.salt}:${code}`);
  if (!equalText(candidate, payload.codeHash)) return { ok: false, reason: "code" };

  return { ok: true, id: payload.id, tokenHash: sha(token) };
}
