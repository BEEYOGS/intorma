import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const SECRET = process.env.ADMIN_SECRET || process.env.SESSION_SECRET || "intorma-admin-dev-secret";
const TTL_MS = 1000 * 60 * 60 * 24 * 7;

export function signAdminToken(): string {
  const nonce = randomBytes(16).toString("hex");
  const exp = String(Date.now() + TTL_MS);
  const payload = `${exp}.${nonce}`;
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  if (!/^[0-9a-f]{32}$/i.test(nonce) || !/^[0-9a-f]{64}$/i.test(sig)) return false;
  const expected = createHmac("sha256", SECRET).update(`${expStr}.${nonce}`).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function requireAdmin(req: Request): Response | null {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!verifyAdminToken(token)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }
  return null;
}
