import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MESSAGE_BODY_MAX,
  messageBodyError,
  messageSnippet,
  messageTime,
  normalizeMessageBody,
  quickRepliesFor,
} from './messages';

test('pesan dinormalisasi dan divalidasi dengan batas jelas', () => {
  assert.equal(normalizeMessageBody('  Halo\r\nstudio  '), 'Halo\nstudio');
  assert.equal(normalizeMessageBody('baris 1\n\n\n\nbaris 2'), 'baris 1\n\nbaris 2');
  assert.equal(normalizeMessageBody('siap\u0000 dicek'), 'siap dicek');
  assert.match(messageBodyError(' ') ?? '', /minimal 2 karakter/);
  assert.match(messageBodyError('x'.repeat(MESSAGE_BODY_MAX + 1)) ?? '', /maksimal/);
  assert.equal(messageBodyError('Halo studio'), null);
});

test('potongan pesan untuk notifikasi selalu ringkas satu baris', () => {
  assert.equal(messageSnippet('  Halo\nstudio   in.torma  '), 'Halo studio in.torma');
  const snippet = messageSnippet('a'.repeat(30), 10);
  assert.equal(snippet.length, 10);
  assert.match(snippet, /…$/);
  assert.equal(messageSnippet('   '), '');
});

test('template balasan cepat tersedia untuk kedua sisi dan waktu pesan aman', () => {
  assert.ok(quickRepliesFor('customer').length >= 3);
  assert.ok(quickRepliesFor('studio').length >= 3);
  assert.notDeepEqual(quickRepliesFor('customer'), quickRepliesFor('studio'));
  assert.equal(messageTime(null), '');
  assert.equal(messageTime('bukan-tanggal'), '');
  assert.match(messageTime('2026-12-04T06:24:00.000Z'), /Des/);
});
