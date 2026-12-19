import test from 'node:test';
import assert from 'node:assert/strict';
import { validasiMutasi, ringkasMutasi } from './stok-audit';

test('mutasi in valid', () => {
  const r = validasiMutasi({ tipe: 'in', itemId: 'a', itemName: 'Kertas', quantity: 5, previousQuantity: 10, newQuantity: 15 });
  assert.equal(r.ok, true);
});

test('mutasi out valid', () => {
  const r = validasiMutasi({ tipe: 'out', itemId: 'a', itemName: 'Kertas', quantity: 3, previousQuantity: 10, newQuantity: 7 });
  assert.equal(r.ok, true);
});

test('mutasi out dengan selisih salah -> error', () => {
  const r = validasiMutasi({ tipe: 'out', itemId: 'a', itemName: 'Kertas', quantity: 3, previousQuantity: 10, newQuantity: 9 });
  assert.equal(r.ok, false);
});

test('stok negatif non-adjust -> error', () => {
  const r = validasiMutasi({ tipe: 'out', itemId: 'a', itemName: 'Kertas', quantity: 15, previousQuantity: 10, newQuantity: -5 });
  assert.equal(r.ok, false);
});

test('itemId kosong -> error', () => {
  const r = validasiMutasi({ tipe: 'in', itemId: '', itemName: 'Kertas', quantity: 1, previousQuantity: 0, newQuantity: 1 });
  assert.equal(r.ok, false);
});

test('tipe tidak dikenal -> error', () => {
  const r = validasiMutasi({ tipe: 'foo' as any, itemId: 'a', itemName: 'Kertas', quantity: 1, previousQuantity: 0, newQuantity: 1 });
  assert.equal(r.ok, false);
});

test('ringkasMutasi', () => {
  const s = ringkasMutasi({ tipe: 'in', itemId: 'a', itemName: 'Kertas', quantity: 5, previousQuantity: 10, newQuantity: 15, orderCode: 'ORD1' });
  assert.match(s, /IN Kertas/);
  assert.match(s, /ORD1/);
});
