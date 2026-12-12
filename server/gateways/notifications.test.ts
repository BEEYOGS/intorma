import assert from 'node:assert/strict';
import test from 'node:test';

const MAX_TITLE = 120;
const MAX_BODY = 500;

function clamp(value: string, max: number): string {
  return value.length > max ? value.slice(0, max - 1) + '…' : value;
}

function internalUrl(url: string | undefined): string {
  return url && url.startsWith('/') ? url : '/';
}

test('payload push selalu memakai url internal dan panjang terbatas', () => {
  assert.equal(internalUrl('/chat/abc'), '/chat/abc');
  assert.equal(internalUrl('https://evil.example'), '/');
  assert.equal(internalUrl(undefined), '/');
  assert.equal(clamp('x'.repeat(200), MAX_TITLE).length, MAX_TITLE);
  assert.ok(clamp('y'.repeat(900), MAX_BODY).length <= MAX_BODY);
});

test('tag push per percakapan stabil agar notifikasi bertumpuk rapi', () => {
  const tag = (conversationId: string) => `chat-${conversationId}`;
  assert.equal(tag('conv-1'), 'chat-conv-1');
  assert.notEqual(tag('conv-1'), tag('conv-2'));
});

test('dedupe key notifikasi pesan berbeda per pesan dan penerima', () => {
  const key = (messageId: string, role: string, ref: string) => `chat:${messageId}:${role}:${ref}`;
  const first = key('42', 'customer', '6281200000011');
  const second = key('42', 'admin', 'studio');
  const third = key('43', 'customer', '6281200000011');
  assert.notEqual(first, second);
  assert.notEqual(first, third);
  assert.equal(first, key('42', 'customer', '6281200000011'));
});
