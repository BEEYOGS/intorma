import test from 'node:test';
import assert from 'node:assert/strict';
import { logger, sanitizeFields } from './logger';

test('sanitizeFields menyamarkan field wa', () => {
  const out = sanitizeFields({ wa: '6281234567890', order: 'ORD-1' });
  assert.equal(out.wa, '***7890');
  assert.equal(out.order, 'ORD-1');
});

test('sanitizeFields menyamarkan pola telepon dalam string', () => {
  const out = sanitizeFields({ msg: 'hubungi 081234567890 sekarang' });
  assert.equal(String(out.msg).includes('081234567890'), false);
  assert.match(String(out.msg), /\*\*\*7890/);
});

test('sanitizeFields menyamarkan nested object', () => {
  const out = sanitizeFields({ customer: { wa: '6289998887776' } }) as any;
  assert.equal(out.customer.wa, '***7776');
});

test('sanitizeFields tidak merusak angka non-telepon', () => {
  const out = sanitizeFields({ count: 42, code: 'ABC-123' });
  assert.equal(out.count, 42);
  assert.equal(out.code, 'ABC-123');
});

test('logger.error menyamarkan nomor telepon di field (jalur emit)', () => {
  const chunks: string[] = [];
  const orig = process.stderr.write.bind(process.stderr);
  (process.stderr as any).write = (c: any) => {
    chunks.push(String(c));
    return true;
  };
  try {
    logger.error('test wa 6281234567890', { wa: '6281234567890' });
  } finally {
    process.stderr.write = orig as any;
  }
  const out = chunks.join('');
  assert.equal(out.includes('6281234567890'), false);
  assert.match(out, /\*\*\*7890/);
});
