import { createHmac, randomBytes } from "node:crypto";

/**
 * Cookie sesi untuk CI a11y. Ditulis ke $GITHUB_ENV sebagai pasangan key=value.
 * Tanda tangannya memakai secret dummy dari workflow, bukan secret produksi.
 */
const adminSecret = process.env.ADMIN_SECRET;
if (!adminSecret) {
  console.error("ADMIN_SECRET belum diisi.");
  process.exit(1);
}

const expiresAt = Date.now() + 60 * 60_000;
const adminPayload = `1.0.${expiresAt}.${randomBytes(8).toString("hex")}`;
const adminSignature = createHmac("sha256", adminSecret).update(adminPayload).digest("hex");

const customerSecret = process.env.CUSTOMER_SECRET || adminSecret;
const customerPayload = `customer-1-${expiresAt}-0`;
const customerSignature = createHmac("sha256", customerSecret).update(customerPayload).digest("hex");

console.log(`A11Y_ADMIN_COOKIE=${adminPayload}.${adminSignature}`);
console.log(`A11Y_CUSTOMER_COOKIE=1.${expiresAt}.0.${customerSignature}`);
