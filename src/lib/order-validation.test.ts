import test from 'node:test';
import assert from 'node:assert/strict';
import {
  errorSummary,
  firstErrorField,
  hasOrderErrors,
  validateDeadline,
  validateFileLink,
  validateOrder,
} from './order-validation';
import type { Service } from './types';

const baseInput = {
  name: 'Uji QA',
  wa: '081234567890',
  fileLink: '',
  deadlineIso: '2999-01-01T10:00:00.000Z',
  service: { category: 'print', price_from: 50000 } as Pick<Service, 'category' | 'price_from'> as Pick<Service, 'category' | 'price_from'>,
  designAck: false,
};

test('validateOrder accepts a complete order', () => {
  assert.deepEqual(validateOrder(baseInput), {});
  assert.equal(hasOrderErrors(validateOrder(baseInput)), false);
});

test('validateOrder reports name, wa, and quote errors together', () => {
  const errors = validateOrder({
    ...baseInput,
    name: 'A',
    wa: '12345',
    quoteError: 'Ukuran terlalu besar.',
  });
  assert.equal(errors.name?.includes('nama'), true);
  assert.equal(errors.wa?.includes('WhatsApp'), true);
  assert.equal(errors.quote, 'Ukuran terlalu besar.');
  assert.equal(hasOrderErrors(errors), true);
});

test('validateOrder skips quote errors for services without pricing', () => {
  const errors = validateOrder({
    ...baseInput,
    service: { category: 'other', price_from: 0 } as Pick<Service, 'category' | 'price_from'>,
    quoteError: 'Harga belum tersedia.',
  });
  assert.equal(errors.quote, undefined);
});

test('validateOrder requires design acknowledgement for design services', () => {
  const errors = validateOrder({ ...baseInput, service: { category: 'design', price_from: 0 } as Pick<Service, 'category' | 'price_from'> });
  assert.equal(errors.designAck?.includes('paket desain'), true);
});

test('validateFileLink allows empty links and rejects malformed ones', () => {
  assert.equal(validateFileLink(''), '');
  assert.equal(validateFileLink('   '), '');
  assert.equal(validateFileLink('https://drive.google.com/file/d/abc'), '');
  assert.equal(validateFileLink('drive.google.com/abc').startsWith('Tautan file'), true);
  assert.equal(validateFileLink('ftp://files.example.com/a.pdf').startsWith('Tautan file'), true);
});

test('validateDeadline rejects past and invalid dates', () => {
  const now = new Date('2026-01-10T00:00:00.000Z');
  assert.equal(validateDeadline('2026-01-11T00:00:00.000Z', now), '');
  assert.equal(validateDeadline('2026-01-01T00:00:00.000Z', now).includes('lewat'), true);
  assert.equal(validateDeadline('', now).includes('Tentukan'), true);
  assert.equal(validateDeadline('bukan-tanggal', now).includes('tidak valid'), true);
});

test('firstErrorField and errorSummary follow the visual field order', () => {
  const errors = validateOrder({
    ...baseInput,
    name: '',
    wa: '',
    service: { category: 'design', price_from: 0 } as Pick<Service, 'category' | 'price_from'>,
  });
  assert.equal(firstErrorField(errors), 'name');
  assert.equal(errorSummary(errors), errors.name);
  assert.equal(firstErrorField({}), null);
  assert.equal(errorSummary({}), '');
});