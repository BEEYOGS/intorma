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

test('rework membuat tugas yang bisa ditelusuri dan tidak digandakan saat disimpan ulang', () => {
  const t0 = Date.parse('2026-12-05T10:00:00.000Z');
  const first = sanitizeQcPatch(
    { status: 'rework', note: 'Warna aksen bergeser dari brief' },
    emptyQcRecord('belum'),
    t0,
    'INT-UJI1',
  );
  assert.ok(typeof first !== 'string');
  assert.equal(first.rework_count, 1);
  assert.equal(first.rework_tasks?.length, 1);
  const tugas = first.rework_tasks![0];
  assert.equal(tugas.id, 'rw-INT-UJI1-1');
  assert.equal(tugas.orderCode, 'INT-UJI1');
  assert.equal(tugas.alasan, 'Warna aksen bergeser dari brief');
  assert.equal(tugas.status, 'open');
  assert.equal(tugas.createdAt, new Date(t0).toISOString());
  assert.equal(tugas.riwayat.length, 1);

  const repeat = sanitizeQcPatch({ note: 'Masih bergeser' }, first, t0 + 10_000, 'INT-UJI1');
  assert.ok(typeof repeat !== 'string');
  assert.equal(repeat.rework_count, 1);
  assert.equal(repeat.rework_tasks?.length, 1);
  assert.equal(repeat.rework_tasks![0].alasan, 'Warna aksen bergeser dari brief');
});

test('QC lolos menutup tugas rework terbuka dan siklus berikutnya membuat tugas baru', () => {
  const t0 = Date.parse('2026-12-05T10:00:00.000Z');
  const rework1 = sanitizeQcPatch(
    { status: 'rework', note: 'Warna aksen bergeser' },
    emptyQcRecord('belum'),
    t0,
    'INT-UJI2',
  );
  assert.ok(typeof rework1 !== 'string');
  const lolos = sanitizeQcPatch(
    { status: 'lolos', note: 'Sudah diperbaiki' },
    rework1,
    t0 + 60_000,
    'INT-UJI2',
  );
  assert.ok(typeof lolos !== 'string');
  assert.equal(lolos.rework_tasks?.[0].status, 'done');
  assert.equal(lolos.rework_tasks?.[0].updatedAt, new Date(t0 + 60_000).toISOString());
  assert.equal(lolos.rework_tasks?.[0].riwayat.at(-1)?.status, 'done');
  assert.equal(lolos.rework_tasks?.[0].riwayat.at(-1)?.note, 'QC lolos');

  const rework2 = sanitizeQcPatch(
    { status: 'rework', note: 'Potongan tepi kasar' },
    lolos,
    t0 + 120_000,
    'INT-UJI2',
  );
  assert.ok(typeof rework2 !== 'string');
  assert.equal(rework2.rework_count, 2);
  assert.equal(rework2.rework_tasks?.length, 2);
  assert.equal(rework2.rework_tasks?.[0].status, 'done');
  assert.equal(rework2.rework_tasks?.[1].status, 'open');
  assert.equal(rework2.rework_tasks?.[1].id, 'rw-INT-UJI2-2');
  assert.equal(rework2.rework_tasks?.[1].alasan, 'Potongan tepi kasar');
});

test('tugas rework dimiliki server dan kiriman klien diabaikan', () => {
  const t0 = Date.parse('2026-12-05T10:00:00.000Z');
  const forged = sanitizeQcPatch(
    {
      status: 'rework',
      note: 'Tepi potong kasar',
      rework_tasks: [
        {
          id: 'palsu',
          orderCode: 'PALSU',
          alasan: 'palsu',
          status: 'done',
          createdAt: '2020-01-01T00:00:00.000Z',
          updatedAt: '2020-01-01T00:00:00.000Z',
          riwayat: [],
        },
      ],
    },
    emptyQcRecord('belum'),
    t0,
    'INT-UJI3',
  );
  assert.ok(typeof forged !== 'string');
  assert.equal(forged.rework_tasks?.length, 1);
  assert.equal(forged.rework_tasks?.[0].id, 'rw-INT-UJI3-1');
  assert.equal(forged.rework_tasks?.[0].status, 'open');

  const forgedClose = sanitizeQcPatch(
    { status: 'lolos', rework_tasks: [] },
    forged,
    t0 + 5_000,
    'INT-UJI3',
  );
  assert.ok(typeof forgedClose !== 'string');
  assert.equal(forgedClose.rework_tasks?.length, 1, 'tugas lama tidak boleh dihapus klien');
  assert.equal(forgedClose.rework_tasks?.[0].status, 'done');
});

test('normalizeQcRecord menyelamatkan tugas rework lama dan membuang yang rusak', () => {
  const qc = normalizeQcRecord({
    status: 'rework',
    note: 'warna',
    rework_count: 2,
    rework_tasks: [
      {
        id: 'lama-1',
        orderCode: 'INT-X',
        alasan: 'warna belang',
        status: 'done',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        riwayat: [{ at: '2026-12-01T00:00:00.000Z', status: 'open' }],
      },
      { id: 'rusak', status: 'ngawur', alasan: 'x', createdAt: '2026-12-01T00:00:00.000Z' },
      'bukan objek',
    ],
  });
  assert.equal(qc.rework_tasks?.length, 1);
  assert.equal(qc.rework_tasks?.[0].id, 'lama-1');
  assert.equal(qc.rework_tasks?.[0].riwayat.length, 1);
  const tanpa = normalizeQcRecord({ status: 'lolos', note: 'aman' });
  assert.deepEqual(tanpa.rework_tasks, []);
});
