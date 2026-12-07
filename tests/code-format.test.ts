import assert from "node:assert/strict";
import test from "node:test";
import { isValidCode, normalizeCode } from "../src/lib/code-format";

test("normalizes new and legacy order codes", () => {
  assert.equal(normalizeCode(" int-291126001 "), "INT-291126001");
  assert.equal(normalizeCode("291126001"), "INT-291126001");
  assert.equal(normalizeCode("INT ABC 123"), "INT-ABC123");
  assert.equal(normalizeCode("int-abc-123"), "INT-ABC123");
});

test("accepts the current and legacy formats", () => {
  assert.equal(isValidCode("INT-291126001"), true);
  assert.equal(isValidCode("int 291126001"), true);
  assert.equal(isValidCode("INT-ABC123"), true);
  assert.equal(isValidCode("abc123"), true);
});

test("rejects malformed or ambiguous codes", () => {
  assert.equal(isValidCode(""), false);
  assert.equal(isValidCode("INT-"), false);
  assert.equal(isValidCode("INT-12345"), false);
  assert.equal(isValidCode("INT-ABC12"), false);
  assert.equal(isValidCode("INT-ABC1234"), false);
  assert.equal(isValidCode("INV-ABC123"), false);
});
