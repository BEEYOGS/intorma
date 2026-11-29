import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOMER_SESSION_MAX_AGE,
  createCustomerSessionToken,
  parseCustomerSessionToken,
} from "../src/lib/customer-session";

const secret = "unit-test-secret";
const now = 1_700_000_000_000;
const expiresAt = now + CUSTOMER_SESSION_MAX_AGE * 1000;

function legacyToken(id: number, exp: number, key = secret): string {
  const signature = createHmac("sha256", key)
    .update(`customer-${id}-${exp}`)
    .digest("hex");
  return `${id}.${exp}.${signature}`;
}

test("menerima cookie lama tiga bagian sebagai token_version 0", () => {
  const session = parseCustomerSessionToken(secret, legacyToken(7, expiresAt), now);
  assert.deepEqual(session, { id: 7, expiresAt, version: 0 });
});

test("menerima cookie baru yang menyertakan token_version", () => {
  const token = createCustomerSessionToken(secret, 7, expiresAt, 3);
  const session = parseCustomerSessionToken(secret, token, now);
  assert.deepEqual(session, { id: 7, expiresAt, version: 3 });
});

test("versi termasuk dalam tanda tangan, jadi tidak bisa ditukar", () => {
  const token = createCustomerSessionToken(secret, 7, expiresAt, 3).split(".");
  token[2] = "4";
  assert.equal(parseCustomerSessionToken(secret, token.join("."), now), null);
});

test("menolak token expired, rusak, atau tanpa secret", () => {
  assert.equal(parseCustomerSessionToken(secret, legacyToken(7, now - 1), now), null);
  assert.equal(parseCustomerSessionToken(secret, "7.abc.def", now), null);
  assert.equal(parseCustomerSessionToken(secret, `${legacyToken(7, expiresAt)}.extra`, now), null);
  assert.equal(parseCustomerSessionToken("", legacyToken(7, expiresAt), now), null);
  assert.equal(parseCustomerSessionToken(secret, undefined, now), null);
});

test("menolak id, expiry, dan versi yang tidak valid", () => {
  assert.equal(parseCustomerSessionToken(secret, legacyToken(0, expiresAt), now), null);
  assert.equal(parseCustomerSessionToken(secret, legacyToken(1.5, expiresAt), now), null);
  assert.throws(() => createCustomerSessionToken(secret, 7, expiresAt, -1));
  assert.throws(() => createCustomerSessionToken("", 7, expiresAt, 0));
});
