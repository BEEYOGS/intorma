import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsv,
  csvDateStamp,
  filterByDateRange,
  localDateKey,
} from './export-csv';

test('buildCsv writes header and escapes quotes, commas, and newlines', () => {
  const csv = buildCsv(
    [
      { name: 'Nadia "Nad" Kusuma', note: 'Baris satu\nbaris dua', total: 204000 },
      { name: 'Budi', note: null, total: 0 },
    ],
    [
      { header: 'Nama', value: (row) => row.name },
      { header: 'Catatan', value: (row) => row.note },
      { header: 'Total', value: (row) => row.total },
    ],
  );

  assert.equal(
    csv,
    '"Nama","Catatan","Total"\r\n' +
      '"Nadia ""Nad"" Kusuma","Baris satu\nbaris dua",204000\r\n' +
      '"Budi",,0',
  );
});

test('buildCsv keeps leading-zero text cells quoted', () => {
  const csv = buildCsv([{ wa: '081298765432' }], [{ header: 'WA', value: (row) => row.wa }]);
  assert.equal(csv, '"WA"\r\n"081298765432"');
});

test('localDateKey uses local calendar date and rejects invalid values', () => {
  assert.equal(localDateKey('2026-12-04T23:30:00'), '2026-12-04');
  assert.equal(localDateKey('bukan-tanggal'), null);
});

test('filterByDateRange is inclusive and supports open-ended bounds', () => {
  const rows = [
    { id: 1, created_at: '2026-12-01T10:00:00' },
    { id: 2, created_at: '2026-12-03T10:00:00' },
    { id: 3, created_at: '2026-12-05T10:00:00' },
  ];

  assert.deepEqual(
    filterByDateRange(rows, '2026-12-02', '2026-12-04', (row) => row.created_at).map((row) => row.id),
    [2],
  );
  assert.deepEqual(
    filterByDateRange(rows, '', '2026-12-03', (row) => row.created_at).map((row) => row.id),
    [1, 2],
  );
  assert.deepEqual(
    filterByDateRange(rows, '2026-12-04', '', (row) => row.created_at).map((row) => row.id),
    [3],
  );
  assert.equal(filterByDateRange(rows, '', '', (row) => row.created_at).length, 3);
});

test('csvDateStamp formats local YYYY-MM-DD', () => {
  assert.equal(csvDateStamp(new Date(2026, 11, 4)), '2026-12-04');
});
