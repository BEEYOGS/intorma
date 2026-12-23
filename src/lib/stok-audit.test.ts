import test from 'node:test';
import assert from 'node:assert/strict';
import { validasiMutasi, ringkasMutasi, auditMutasi } from './stok-audit';
import type { InventoryMovement } from './types';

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
  assert.match(s, /\+5/);
  assert.match(s, /ORD1/);
});

test('ringkasMutasi menampilkan selisih saldo sebenarnya, bukan besaran quantity', () => {
  const keluar = ringkasMutasi({ tipe: 'out', itemId: 'a', itemName: 'Kertas', quantity: 3, previousQuantity: 10, newQuantity: 7 });
  assert.match(keluar, /10 -> 7 \(-3\)/);
  // Baris rusak: OUT 2 tetapi saldo turun 5 -> tampil -5 agar arah yang salah terlihat.
  const rusak = ringkasMutasi({ tipe: 'out', itemId: 'a', itemName: 'Kertas', quantity: 2, previousQuantity: 10, newQuantity: 5 });
  assert.match(rusak, /10 -> 5 \(-5\)/);
});

function movement(partial: Partial<InventoryMovement> & Pick<InventoryMovement, 'type' | 'quantity' | 'previous_quantity' | 'new_quantity'>): InventoryMovement {
  return {
    id: 'mv-1',
    item_id: 'item-1',
    item_name: 'Kertas',
    note: 'uji',
    actor: 'admin',
    created_at: '2026-12-23T00:00:00.000Z',
    ...partial,
  };
}

test('auditMutasi kosong dianggap konsisten', () => {
  const laporan = auditMutasi([]);
  assert.equal(laporan.ok, true);
  assert.equal(laporan.total, 0);
  assert.equal(laporan.konsisten, 0);
  assert.deepEqual(laporan.temuan, []);
});

test('auditMutasi meloloskan mutasi masuk dan keluar yang konsisten', () => {
  const laporan = auditMutasi([
    movement({ id: 'in-1', type: 'in', quantity: 10, previous_quantity: 0, new_quantity: 10 }),
    movement({ id: 'out-1', type: 'out', quantity: 3, previous_quantity: 10, new_quantity: 7 }),
  ]);
  assert.equal(laporan.ok, true);
  assert.equal(laporan.total, 2);
  assert.equal(laporan.konsisten, 2);
});

test('auditMutasi menemukan baris rusak dan menyebut itemnya', () => {
  const laporan = auditMutasi([
    movement({ id: 'ok', type: 'in', quantity: 5, previous_quantity: 0, new_quantity: 5 }),
    // Delta salah: keluar 3 tetapi saldo turun 4.
    movement({ id: 'rusak', type: 'out', quantity: 3, previous_quantity: 5, new_quantity: 1 }),
  ]);
  assert.equal(laporan.ok, false);
  assert.equal(laporan.total, 2);
  assert.equal(laporan.konsisten, 1);
  assert.equal(laporan.temuan.length, 1);
  assert.equal(laporan.temuan[0].movement.id, 'rusak');
  assert.match(laporan.temuan[0].ringkasan, /OUT Kertas/);
  assert.ok(laporan.temuan[0].errors.length > 0);
});

test('auditMutasi menandai saldo negatif dan arah terbalik', () => {
  const laporan = auditMutasi([
    // "Masuk" tetapi saldo justru turun.
    movement({ id: 'arah', type: 'in', quantity: 4, previous_quantity: 10, new_quantity: 6 }),
    // Keluar melebihi saldo.
    movement({ id: 'negatif', type: 'out', quantity: 20, previous_quantity: 10, new_quantity: -10 }),
  ]);
  assert.equal(laporan.ok, false);
  assert.deepEqual(laporan.temuan.map((t) => t.movement.id), ['arah', 'negatif']);
});
