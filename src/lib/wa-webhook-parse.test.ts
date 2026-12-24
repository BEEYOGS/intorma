import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIncomingWaWebhook } from './wa-webhook-parse.ts';

test('parseIncomingWaWebhook membaca payload GoWA v10 & mendeteksi kode pesanan', () => {
  const res = parseIncomingWaWebhook({
    payload: {
      from: '6289617607952@s.whatsapp.net',
      body: 'Halo cek pesanan int-241226001 ya',
    },
  });
  assert.equal(res.sender, '6289617607952');
  assert.equal(res.orderCode, 'INT-241226001');
  assert.equal(res.isGroup, false);
});

test('parseIncomingWaWebhook mengenali pesan grup', () => {
  const res = parseIncomingWaWebhook({ from: '120363012345@g.us', message: 'Info spanduk' });
  assert.equal(res.isGroup, true);
  assert.equal(res.orderCode, null);
});
