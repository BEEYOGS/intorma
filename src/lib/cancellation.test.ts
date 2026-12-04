import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANCEL_REASON_MAX,
  cancelReasonError,
  cancelRequestBlocker,
  normalizeCancelReason,
} from './cancellation';

test('alasan pembatalan di-trim, dibatasi, dan divalidasi', () => {
  assert.equal(normalizeCancelReason('  jadwal acara bergeser  '), 'jadwal acara bergeser');
  assert.equal(normalizeCancelReason('x'.repeat(900)).length, CANCEL_REASON_MAX);
  assert.match(cancelReasonError('batal') ?? '', /minimal 8 karakter/);
  assert.equal(cancelReasonError('jadwal acara bergeser'), null);
});

test('permintaan pembatalan diblokir untuk status final atau yang sudah diajukan', () => {
  assert.equal(cancelRequestBlocker({ status: 'dikerjakan' }), null);
  assert.match(cancelRequestBlocker({ status: 'selesai' }) ?? '', /sudah selesai/);
  assert.match(cancelRequestBlocker({ status: 'batal' }) ?? '', /sudah dibatalkan/);
  assert.match(
    cancelRequestBlocker({ status: 'menunggu', cancel_requested_at: '2026-01-01T00:00:00.000Z' }) ?? '',
    /menunggu tinjauan admin/,
  );
});
