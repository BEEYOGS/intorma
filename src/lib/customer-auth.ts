import { createHash, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { sql } from "./db";
import {
  CUSTOMER_COOKIE,
  CUSTOMER_SESSION_MAX_AGE,
  createCustomerSessionToken,
  parseCustomerSessionToken,
} from "./customer-session";

const scryptAsync = promisify(scrypt);
const secret = () => process.env.CUSTOMER_SECRET || process.env.ADMIN_SECRET || "";
const HASH_FORMAT = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

export type Customer = {
  id: number;
  name: string;
  wa: string;
  email: string;
};

function sha(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

/** Hash rusak/import manual tidak boleh lolos dengan password sembarangan. */
export function verifyPassword(password: string, stored: string): boolean {
  const value = String(stored);
  if (!HASH_FORMAT.test(value)) return false;
  const [salt, hash] = value.split(":");
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== 64) return false;
  const actual = scryptSync(password, salt, expected.length);
  return timingSafeEqual(expected, actual);
}

/** Versi async supaya verifikasi banyak akun tidak memblokir event loop. */
export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  const value = String(stored);
  if (!HASH_FORMAT.test(value)) return false;
  const [salt, hash] = value.split(":");
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== 64) return false;
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  return timingSafeEqual(expected, actual);
}

export async function setCustomerSession(id: number, tokenVersion = 0) {
  const expiresAt = Date.now() + CUSTOMER_SESSION_MAX_AGE * 1000;
  (await cookies()).set(
    CUSTOMER_COOKIE,
    createCustomerSessionToken(secret(), id, expiresAt, tokenVersion),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: CUSTOMER_SESSION_MAX_AGE,
      path: "/",
    },
  );
}

export async function clearCustomerSession() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}

/** Menaikkan versi token: semua cookie lama pelanggan ini langsung tidak berlaku. */
export async function revokeCustomerSessions(id: number): Promise<number | null> {
  const rows = (await sql`
    update customers set token_version = token_version + 1
    where id = ${id} returning token_version
  `) as Array<Record<string, unknown>>;
  return rows[0] ? Number(rows[0].token_version) : null;
}

export async function getCustomer(): Promise<Customer | null> {
  const value = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  const session = parseCustomerSessionToken(secret(), value);
  if (!session) return null;

  const rows = (await sql`
    select id, name, wa, email, token_version from customers where id = ${session.id}
  `) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row || Number(row.token_version) !== session.version) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    wa: String(row.wa),
    email: String(row.email),
  };
}

/**
 * Pesanan lama dengan nomor WhatsApp yang sama hanya dihubungkan bila pengguna
 * secara eksplisit meminta klaim saat registrasi/masuk (tombol "Hubungkan
 * pesanan lama"). Profil tidak pernah memindahkan pesanan nomor lain.
 */
export async function claimOrders(customerId: number, wa: string) {
  await sql`update orders set customer_id = ${customerId} where customer_id is null and wa = ${wa}`;
}

export function sha256(value: string): string {
  return sha(value).toString("hex");
}
