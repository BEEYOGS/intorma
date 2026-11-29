import { createHmac, timingSafeEqual } from "node:crypto";

export const CUSTOMER_COOKIE = "int_customer";
export const CUSTOMER_SESSION_MAX_AGE = 60 * 60 * 24 * 30;
export const CUSTOMER_PASSWORD_MIN = 8;
export const CUSTOMER_PASSWORD_MAX = 128;

export type CustomerSession = {
  id: number;
  expiresAt: number;
  /** 0 = cookie lama tiga bagian; cookie baru menyertakan versi ini. */
  version: number;
};

function signature(secret: string, id: number, expiresAt: number, version: number, legacy: boolean): string {
  const payload = legacy
    ? `customer-${id}-${expiresAt}`
    : `customer-${id}-${expiresAt}-${version}`;
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/** Token baru: id.expiresAt.tokenVersion.signature. */
export function createCustomerSessionToken(
  secret: string,
  id: number,
  expiresAt: number,
  version: number,
): string {
  if (!secret) throw new Error("Customer session secret belum tersedia.");
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Customer id tidak valid.");
  if (!Number.isSafeInteger(expiresAt)) throw new Error("Customer session expiry tidak valid.");
  if (!Number.isSafeInteger(version) || version < 0) throw new Error("Customer token version tidak valid.");
  return `${id}.${expiresAt}.${version}.${signature(secret, id, expiresAt, version, false)}`;
}

/**
 * Menerima dua format:
 * - lama: id.expiresAt.signature (dianggap token_version = 0)
 * - baru: id.expiresAt.tokenVersion.signature
 *
 * Versi tetap diverifikasi oleh pemanggil terhadap database, jadi cookie lama
 * otomatis tidak berlaku setelah password diubah atau sesi dicabut.
 */
export function parseCustomerSessionToken(
  secret: string,
  token: string | undefined,
  now = Date.now(),
): CustomerSession | null {
  if (!secret || !token) return null;
  const parts = token.split(".");
  const legacy = parts.length === 3;
  if (!legacy && parts.length !== 4) return null;

  const id = Number(parts[0]);
  const expiresAt = Number(parts[1]);
  const version = legacy ? 0 : Number(parts[2]);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  if (!Number.isSafeInteger(version) || version < 0) return null;

  const supplied = parts[parts.length - 1];
  if (!/^[0-9a-f]{64}$/i.test(supplied)) return null;
  const expected = signature(secret, id, expiresAt, version, legacy);
  const left = Buffer.from(supplied, "hex");
  const right = Buffer.from(expected, "hex");
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;

  return { id, expiresAt, version };
}
