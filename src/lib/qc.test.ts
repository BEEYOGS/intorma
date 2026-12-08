import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyQcRecord,
  normalizeQcRecord,
  qcCompletionBlocker,
  qcMetrics,
  qcWasteTotal,
  sanitizeQcPatch,
} from './qc';

test('emptyQcRecord memakai status tidak wajib untuk pesanan lama', () => {
  const qc = emptyQcRecord();
  assert.equal(qc.status, 'tidak_wajib');
  assert.equal(qc.waste_qty, null);
  assert.equal(qc.rework_count, 0);
});

test('normalizeQcRecord menyelamatkan data lama tanpa status', () => {
  const qc = normalizeQcRecord({ note: '  cek warna  ', waste_qty: '3', waste_unit: 'lembar' });
  assert.equal(qc.status, 'tidak_wajib');
  assert.equal(qc.note, 'cek warna');
  assert.equal(qc.waste_qty, 3);
  assert.equal(qc.waste_unit, 'lembar');
});

test('normalizeQcRecord menolak satuan dan angka waste yang tidak masuk akal', () => {
  const qc = normalizeQcRecord({ status: 'lolos', waste_qty: -2, waste_unit: 'kilogram' });
  assert.equal(qc.status, 'lolos');
  assert.equal(qc.waste_qty, null);
  assert.equal(qc.waste_unit, '');
});

test('QC lolos mencatat waktu pemeriksaan', () => {
  const now = Date.parse('2026-12-05T10:00:00.000Z');
  const qc = sanitizeQcPatch({ status: 'lolos', note: 'Warna dan potong aman' }, emptyQcRecord('belum'), now);
  assert.ok(typeof qc !== 'string');
  assert.equal(qc.status, 'lolos');
  assert.equal(qc.checked_at, '2026-12-05T10:00:00.000Z');
});

test('rework wajib beralasan dan menambah hitungan', () => {
  const previous = emptyQcRecord('belum');
  const invalid = sanitizeQcPatch({ status: 'rework' }, previous);
  assert.equal(typeof invalid, 'string');

  const qc = sanitizeQcPatch(
    { status: 'rework', note: 'Hasil potong bergeser 3 mm', waste_qty: 4, waste_unit: 'lembar' },
    previous,
  );
  assert.ok(typeof qc !== 'string');
  assert.equal(qc.status, 'rework');
  assert.equal(qc.rework_count, 1);
  assert.equal(qc.waste_qty, 4);

  const repeated = sanitizeQcPatch({ note: 'Masih bergeser' }, qc);
  assert.ok(typeof repeated !== 'string');
  assert.equal(repeated.rework_count, 1, 'menyimpan ulang rework tidak menambah hitungan');
});

test('waste tanpa satuan ditolak', () => {
  const result = sanitizeQcPatch(
    { status: 'lolos', waste_qty: 10 },
    emptyQcRecord('belum'),
  );
  assert.equal(result, 'Pilih satuan waste (lembar, m², pcs, atau gram).');
});

test('waste nol membersihkan satuan dan catatan', () => {
  const withWaste = sanitizeQcPatch(
    { status: 'lolos', waste_qty: 2, waste_unit: 'm2', waste_note: 'sisa potong' },
    emptyQcRecord('belum'),
  );
  assert.ok(typeof withWaste !== 'string');
  const cleared = sanitizeQcPatch({ waste_qty: 0 }, withWaste);
  assert.ok(typeof cleared !== 'string');
  assert.equal(cleared.waste_qty, null);
  assert.equal(cleared.waste_unit, '');
  assert.equal(cleared.waste_note, '');
});

test('gerbang QC memblokir status belum dan rework', () => {
  assert.match(qcCompletionBlocker(emptyQcRecord('belum')) ?? '', /Catat hasil QC/);
  assert.match(
    qcCompletionBlocker({ ...emptyQcRecord('rework'), note: 'warna belang' }) ?? '',
    /rework/,
  );
  assert.equal(qcCompletionBlocker(emptyQcRecord('lolos')), null);
  assert.equal(qcCompletionBlocker(emptyQcRecord('tidak_wajib')), null);
  assert.equal(qcCompletionBlocker(undefined), null, 'data lama tanpa QC tidak diblokir');
});

test('qcMetrics menghitung pass rate dan total waste', () => {
  const metrics = qcMetrics([
    { qc: { ...emptyQcRecord('lolos'), waste_qty: 2, waste_unit: 'lembar' } },
    { qc: { ...emptyQcRecord('lolos'), waste_qty: 0.5, waste_unit: 'm2' } },
    { qc: emptyQcRecord('rework') },
    { qc: emptyQcRecord('belum') },
    { qc: emptyQcRecord('tidak_wajib') },
  ]);
  assert.equal(metrics.checked, 3);
  assert.equal(metrics.passed, 2);
  assert.equal(metrics.rework, 1);
  assert.equal(metrics.pending, 1);
  assert.equal(metrics.legacy, 1);
  assert.equal(metrics.passRate, 67);
  assert.deepEqual(qcWasteTotal(metrics), [
    { unit: 'lembar', qty: 2 },
    { unit: 'm2', qty: 0.5 },
  ]);
});

test('normalizeQcRecord menjaga checked_at hanya untuk hasil final', () => {
  const rework = normalizeQcRecord({
    status: 'rework',
    note: 'salah warna',
    checked_at: '2026-12-05T08:00:00.000Z',
  });
  assert.equal(rework.checked_at, '2026-12-05T08:00:00.000Z');
  assert.equal(rework.rework_count, 1);

  const reset = normalizeQcRecord({
    status: 'belum',
    checked_at: '2026-12-05T08:00:00.000Z',
  });
  assert.equal(reset.checked_at, null);
});
