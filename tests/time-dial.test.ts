import assert from "node:assert/strict";
import test from "node:test";
import { dialAngle, dialIndexFromPoint, dialPosition } from "../src/lib/time-dial";

test("posisi angka dial tetap di dalam kotak dan berurutan searah jarum jam", () => {
  const top = dialPosition(0);
  const right = dialPosition(3);
  const bottom = dialPosition(6);
  const left = dialPosition(9);
  assert.ok(Math.abs(top.x - 50) < 0.001);
  assert.ok(top.y < 20);
  assert.ok(right.x > 80);
  assert.ok(Math.abs(right.y - 50) < 0.001);
  assert.ok(bottom.y > 80);
  assert.ok(left.x < 20);
  for (let i = 0; i < 12; i++) {
    const p = dialPosition(i);
    assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
  }
});

test("sudut jarum membungkus dengan benar", () => {
  assert.equal(dialAngle(0), 0);
  assert.equal(dialAngle(3), 90);
  assert.equal(dialAngle(12), 0);
  assert.equal(dialAngle(-1), 330);
});

test("pointer dipetakan ke index terdekat dari atas", () => {
  const cx = 100;
  const cy = 100;
  assert.equal(dialIndexFromPoint(100, 40, cx, cy), 0);
  assert.equal(dialIndexFromPoint(160, 100, cx, cy), 3);
  assert.equal(dialIndexFromPoint(100, 160, cx, cy), 6);
  assert.equal(dialIndexFromPoint(40, 100, cx, cy), 9);
  assert.equal(dialIndexFromPoint(40, 40, cx, cy), 11);
});

test("tengah dial diabaikan agar geseran tidak meloncat", () => {
  assert.equal(dialIndexFromPoint(102, 101, 100, 100, 12, 12), null);
  assert.equal(dialIndexFromPoint(100, 40, 100, 100, 12, 12), 0);
});
