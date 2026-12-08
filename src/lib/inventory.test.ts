import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInventoryBalance,
  isLowInventory,
  validateInventoryItemInput,
  validateInventoryOrderReference,
} from './inventory';

test('flags stock at or below the reorder threshold', () => {
  assert.equal(isLowInventory({ quantity: 5, minimum_quantity: 5 }), true);
  assert.equal(isLowInventory({ quantity: 4, minimum_quantity: 5 }), true);
  assert.equal(isLowInventory({ quantity: 6, minimum_quantity: 5 }), false);
  assert.equal(isLowInventory({ quantity: 0, minimum_quantity: 0 }), false);
});

test('adds and deducts stock while rejecting invalid or insufficient movements', () => {
  assert.deepEqual(calculateInventoryBalance(8, 'in', 2), { previous: 8, next: 10 });
  assert.deepEqual(calculateInventoryBalance(8, 'out', 3), { previous: 8, next: 5 });
  assert.equal(calculateInventoryBalance(2, 'out', 3), null);
  assert.equal(calculateInventoryBalance(2, 'in', 0), null);
  assert.equal(calculateInventoryBalance(-1, 'in', 1), null);
});

test('only links valid order codes to outbound inventory movements', () => {
  assert.deepEqual(validateInventoryOrderReference('out', 'int-ab12cd'), {
    orderCode: 'INT-AB12CD',
    error: null,
  });
  assert.deepEqual(validateInventoryOrderReference('out', undefined), { orderCode: null, error: null });
  assert.match(validateInventoryOrderReference('out', 'not-an-order').error ?? '', /Kode pesanan/);
  assert.match(validateInventoryOrderReference('in', 'INT-AB12CD').error ?? '', /stok keluar/);
});

test('validates item fields and limits', () => {
  const valid = { name: 'Vinyl putih', category: 'media', unit: 'meter', minimum_quantity: 2 };
  assert.equal(validateInventoryItemInput(valid), null);
  assert.match(validateInventoryItemInput({ ...valid, name: ' ' }) ?? '', /Nama/);
  assert.match(validateInventoryItemInput({ ...valid, category: 'unknown' }) ?? '', /Kategori/);
  assert.match(validateInventoryItemInput({ ...valid, minimum_quantity: -1 }) ?? '', /minimum/);
});
