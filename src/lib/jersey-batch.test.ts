import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JERSEY_PRESS_SHRINKAGE_CM,
  buildJerseyOrderSummary,
  computeAdjustedPressSize,
  evaluateJerseyBatch,
  jerseyBatchToCsv,
  mapTableToJerseyRows,
  summarizeJerseySizes,
} from './jersey-batch';

test('computeAdjustedPressSize menambahkan toleransi susut press ±2 cm', () => {
  const res = computeAdjustedPressSize('2xl');
  assert.equal(res.normalizedSize, 'XXL');
  assert.equal(res.known, true);
  assert.equal(res.baseSizeLabel, '57×76 cm');
  assert.match(res.adjustedPressSize, /59×78 cm/);
  assert.match(res.adjustedPressSize, new RegExp(`±${JERSEY_PRESS_SHRINKAGE_CM} cm`));
});

test('evaluateJerseyBatch mendeteksi nama kosong dan nomor punggung duplikat', () => {
  const rows = [
    { id: '1', name: 'ANDI', number: '10', size: 'L', notes: '' },
    { id: '2', name: '', number: '10', size: 'XL', notes: '' },
    { id: '3', name: 'CACA', number: '7', size: 'CUSTOM-9', notes: '' },
  ];
  const evaluated = evaluateJerseyBatch(rows);
  assert.equal(evaluated[0].warnings.length, 1);
  assert.match(evaluated[0].warnings[0], /duplikat/i);
  assert.equal(evaluated[1].warnings.length, 2);
  assert.match(evaluated[2].warnings[0], /di luar tabel/i);

  const summary = summarizeJerseySizes(rows);
  assert.equal(summary.find((s) => s.size === 'L')?.count, 1);
  const csv = jerseyBatchToCsv(rows);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Napung,Nopung,Ukuran/);
  assert.match(buildJerseyOrderSummary(rows, 'Tim Garuda'), /Tim Garuda/);
});

test('mapTableToJerseyRows membaca header CSV/Excel Indonesia', () => {
  const table = [
    ['Nama Punggung', 'Nopung', 'Ukuran', 'Catatan'],
    ['DEDI', '9', 'M', 'Kapten'],
    ['EKA', '12', '2XL', ''],
  ];
  const mapped = mapTableToJerseyRows(table);
  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].name, 'DEDI');
  assert.equal(mapped[0].number, '9');
  assert.equal(mapped[0].size, 'M');
  assert.equal(mapped[1].size, 'XXL');
});
