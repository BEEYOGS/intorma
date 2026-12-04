import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCartItem,
  cartItemCount,
  cartTotalQty,
  loadCart,
  removeCartItem,
  sanitizeCart,
  saveCart,
  updateCartQty,
} from './cart';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('sanitizeCart drops malformed rows, clamps qty, and dedupes service ids', () => {
  assert.deepEqual(
    sanitizeCart([
      { serviceId: 'logo', qty: 2 },
      { serviceId: '  ', qty: 1 },
      { serviceId: 'kaos-dtf', qty: 0 },
      { serviceId: 'logo', qty: 9 },
      { serviceId: 'banner', qty: '3' },
      null,
      'x',
    ]),
    [
      { serviceId: 'logo', qty: 2 },
      { serviceId: 'kaos-dtf', qty: 1 },
      { serviceId: 'banner', qty: 3 },
    ],
  );
});

test('addCartItem appends new service and increments existing one', () => {
  const first = addCartItem([], 'logo');
  assert.deepEqual(first, [{ serviceId: 'logo', qty: 1 }]);
  assert.deepEqual(addCartItem(first, 'logo', 2), [{ serviceId: 'logo', qty: 3 }]);
  assert.deepEqual(addCartItem(first, 'banner', 4), [
    { serviceId: 'logo', qty: 1 },
    { serviceId: 'banner', qty: 4 },
  ]);
});

test('updateCartQty changes count and removes item at zero', () => {
  const items = [
    { serviceId: 'logo', qty: 2 },
    { serviceId: 'banner', qty: 1 },
  ];
  assert.deepEqual(updateCartQty(items, 'logo', 5), [
    { serviceId: 'logo', qty: 5 },
    { serviceId: 'banner', qty: 1 },
  ]);
  assert.deepEqual(updateCartQty(items, 'logo', 0), [{ serviceId: 'banner', qty: 1 }]);
  assert.deepEqual(removeCartItem(items, 'banner'), [{ serviceId: 'logo', qty: 2 }]);
});

test('cart counts distinct services and total qty', () => {
  const items = [
    { serviceId: 'logo', qty: 2 },
    { serviceId: 'banner', qty: 3 },
  ];
  assert.equal(cartItemCount(items), 2);
  assert.equal(cartTotalQty(items), 5);
});

test('saveCart and loadCart round-trip through storage', () => {
  const storage = new MemoryStorage();
  saveCart([{ serviceId: 'logo', qty: 2 }], storage as unknown as Storage);
  assert.deepEqual(loadCart(storage as unknown as Storage), [{ serviceId: 'logo', qty: 2 }]);

  storage.setItem('intorma-cart', '{rusak');
  assert.deepEqual(loadCart(storage as unknown as Storage), []);
});
