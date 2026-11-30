import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createUploadToken,
  formatSessionUploadCode,
  isSessionTaggedUploadCode,
  isSessionUploadCode,
  verifyUploadToken,
} from "../src/lib/upload-token";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const sessionA = "a".repeat(32);
const sessionB = "b".repeat(32);

test("upload token is bound to the httpOnly session and account", () => {
  process.env.UPLOAD_TOKEN_SECRET = "unit-test-only-upload-secret";
  const token = createUploadToken({ customerId: null, sessionId: sessionA });
  assert.ok(token);
  assert.equal(verifyUploadToken(token, { customerId: null, sessionId: sessionA }), true);
  assert.equal(verifyUploadToken(token, { customerId: null, sessionId: sessionB }), false);
  assert.equal(verifyUploadToken(token, { customerId: 7, sessionId: sessionA }), false);
  assert.equal(verifyUploadToken(token, { customerId: null, sessionId: null }), false);
});

test("upload codes carry a session tag that cannot be replayed elsewhere", () => {
  process.env.UPLOAD_TOKEN_SECRET = "unit-test-only-upload-secret";
  const code = formatSessionUploadCode(sessionA);
  assert.equal(code.length, 40);
  assert.match(code, /^u[0-9a-f]{39}$/);
  assert.equal(isSessionTaggedUploadCode(code), true);
  assert.equal(isSessionUploadCode(code, sessionA), true);
  assert.equal(isSessionUploadCode(code, sessionB), false);
  assert.equal(isSessionTaggedUploadCode("c".repeat(40)), false);
});

test("anonymous upload session is issued and checked only through httpOnly cookies", () => {
  const route = source("src/app/api/upload/session/route.ts");
  const init = source("src/app/api/drive/init-upload/route.ts");
  const finalize = source("src/app/api/drive/finalize-upload/route.ts");
  const client = source("src/lib/upload-client.ts");
  const cookie = source("src/lib/upload-session.ts");

  assert.match(route, /ensureUploadSessionId\(\)/);
  assert.match(route, /createUploadToken\(\{ customerId: customer\?\.id \?\? null, sessionId \}\)/);
  assert.match(route, /Cache-Control": "private, no-store/);
  assert.match(cookie, /httpOnly: true/);
  assert.match(cookie, /sameSite: "lax"/);
  assert.match(cookie, /secure: process\.env\.NODE_ENV === "production"/);
  assert.doesNotMatch(cookie, /document\.cookie/);

  for (const handler of [init, finalize]) {
    assert.match(handler, /readUploadSessionId\(\)/);
    assert.match(handler, /verifyUploadToken\([\s\S]*?sessionId,[\s\S]*?\}\)/);
  }
  assert.match(finalize, /formatSessionUploadCode\(sessionId\)/);

  assert.match(client, /fetch\("\/api\/upload\/session"/);
  assert.match(client, /credentials: "same-origin"/);
  assert.match(client, /"x-upload-token": token/);
  assert.doesNotMatch(client, /uploadToken/);

  for (const page of ["src/app/order/page.tsx", "src/app/portal/files/page.tsx"]) {
    assert.doesNotMatch(source(page), /createUploadToken/);
  }

  const actions = source("src/app/actions.ts");
  assert.match(actions, /isSessionUploadCode\(uploadCode, uploadSessionId\)/);
  assert.match(actions, /sessionReferenceCodes/);
  assert.match(actions, /legacyReferenceCodes/);
});
