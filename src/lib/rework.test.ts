import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REWORK_RIWAYAT_MAX,
  REWORK_STATUS_LABEL,
  REWORK_TUGAS_MAX,
  buatRework,
  transisiRework,
  reworkTerbuka,
  hitungReworkPerOrder,
  isStatusRework,
  normalisasiTugasRework,
} from './rework';

test('buat rework status open', () => {
  const r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'warna meleset' });
  assert.equal(r.status, 'open');
  assert.equal(r.riwayat.length, 1);
});

test('transisi open -> in_progress -> done', () => {
  let r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  r = transisiRework(r, 'in_progress');
  assert.equal(r.status, 'in_progress');
  r = transisiRework(r, 'done');
  assert.equal(r.status, 'done');
  assert.equal(r.riwayat.length, 3);
});

test('status tidak valid throws', () => {
  const r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  assert.throws(() => transisiRework(r, 'foo' as any));
});

test('reworkTerbuka', () => {
  let r = buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' });
  r = transisiRework(r, 'done');
  const list = [r, buatRework({ id: 'r2', orderCode: 'ORD2', alasan: 'y' })];
  assert.equal(reworkTerbuka(list).length, 1);
});

test('hitungReworkPerOrder', () => {
  const list = [
    buatRework({ id: 'r1', orderCode: 'ORD1', alasan: 'x' }),
    buatRework({ id: 'r2', orderCode: 'ORD1', alasan: 'y' }),
  ];
  const h = hitungReworkPerOrder(list);
  assert.equal(h.ORD1, 2);
});

test('isStatusRework', () => {
  assert.equal(isStatusRework('open'), true);
  assert.equal(isStatusRework('nope'), false);
});

test('label status rework tersedia untuk UI', () => {
  assert.equal(REWORK_STATUS_LABEL.open, 'Terbuka');
  assert.equal(REWORK_STATUS_LABEL.done, 'Selesai');
});

test('normalisasiTugasRework menyaring data rusak dan membatasi riwayat', () => {
  const valid = buatRework({
    id: 'r1',
    orderCode: 'ORD1',
    alasan: 'warna meleset',
    now: '2026-12-05T10:00:00.000Z',
  });
  const hasil = normalisasiTugasRework(
    [
      valid,
      null,
      'bukan objek',
      { id: 'rusak', alasan: 'tanpa status', createdAt: '2026-12-05T10:00:00.000Z' },
      {
        ...valid,
        id: 'r2',
        orderCode: '',
        riwayat: Array.from({ length: REWORK_RIWAYAT_MAX + 5 }, (_, i) => ({
          at: '2026-12-05T10:00:00.000Z',
          status: 'open' as const,
          note: `event-${i}`,
        })),
      },
    ],
    'FALLBACK',
  );
  assert.equal(hasil.length, 2);
  assert.equal(hasil[0].orderCode, 'ORD1');
  assert.equal(hasil[1].orderCode, 'FALLBACK');
  assert.equal(hasil[1].riwayat.length, REWORK_RIWAYAT_MAX);
  assert.equal(hasil[1].riwayat.at(-1)?.note, `event-${REWORK_RIWAYAT_MAX + 4}`);
});

test('normalisasiTugasRework mempertahankan tugas terbaru saat melebihi batas', () => {
  const banyak = Array.from({ length: REWORK_TUGAS_MAX + 3 }, (_, i) =>
    buatRework({
      id: `r${i + 1}`,
      orderCode: 'ORD1',
      alasan: `alasan ${i + 1}`,
      now: '2026-12-05T10:00:00.000Z',
    }),
  );
  const hasil = normalisasiTugasRework(banyak);
  assert.equal(hasil.length, REWORK_TUGAS_MAX);
  assert.equal(hasil[0].id, 'r4');
  assert.equal(hasil.at(-1)?.id, `r${REWORK_TUGAS_MAX + 3}`);
});
