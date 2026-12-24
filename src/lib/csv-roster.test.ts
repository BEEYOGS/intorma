import test from 'node:test';
import assert from 'node:assert/strict';
import { ordersToCsv, parseRosterCsv } from './csv-roster';
import type { Order } from './types';

test('parseRosterCsv mengenali header Indonesia, koma, titik koma, dan tab Excel', () => {
  const csv = 'Nama Punggung,No Punggung,Ukuran\n"Budi, Jr",10,L\nSiti,7,m';
  assert.deepEqual(parseRosterCsv(csv), [
    { name: 'Budi, Jr', number: '10', size: 'L' },
    { name: 'Siti', number: '7', size: 'M' },
  ]);

  const tsv = 'napung\tnopung\tsize\nAndi\t12\txl';
  assert.deepEqual(parseRosterCsv(tsv), [{ name: 'Andi', number: '12', size: 'XL' }]);

  const semi = 'Rina;9;S';
  assert.deepEqual(parseRosterCsv(semi), [{ name: 'Rina', number: '9', size: 'S' }]);
});

test('ordersToCsv menghasilkan UTF-8 BOM dan escape koma/kutip yang aman', () => {
  const sample = {
    code: 'INT-011226001',
    created_at: '2026-12-24T04:00:00.000Z',
    name: 'Toko "Maju", Singkawang',
    wa: '6281234567890',
    service_label: 'Spanduk Flexi',
    qty: 2,
    status: 'dikerjakan',
    paid: true,
    price: 150000,
    workflow: { designer: 'YG', design_stage: 'siap' },
  } as unknown as Order;

  const out = ordersToCsv([sample]);
  assert.ok(out.startsWith('\uFEFFKode,Tanggal,'), 'harus diawali UTF-8 BOM');
  assert.ok(out.includes('"Toko ""Maju"", Singkawang"'));
  assert.ok(out.includes('LUNAS'));
  assert.ok(out.includes('150000'));
});
