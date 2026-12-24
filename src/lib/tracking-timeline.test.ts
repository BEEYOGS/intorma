import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrackingTimeline } from './tracking-timeline';
import { emptyQcRecord } from './qc';
import { emptyWorkflow } from './workflow';

function baseOrder() {
  return {
    status: 'menunggu' as const,
    paid: false,
    payment_status: 'none' as const,
    file_status: 'upload_web' as const,
    workflow: emptyWorkflow('INT-010126001'),
    qc: emptyQcRecord('belum'),
    pickup: undefined,
    qty: 10,
  };
}

test('timeline memiliki tepat 8 tahap kanonik dan mulai di Menunggu Pembayaran', () => {
  const timeline = buildTrackingTimeline(baseOrder(), null);
  assert.equal(timeline.length, 8);
  assert.equal(timeline[0].key, 'payment');
  assert.equal(timeline[0].state, 'active');
  assert.equal(timeline[7].key, 'done');
  assert.equal(timeline[7].state, 'pending');
});

test('timeline bergerak ke Menunggu ACC, Cetak, Siap Ambil, dan Selesai', () => {
  const waitingAcc = buildTrackingTimeline(
    { ...baseOrder(), paid: true, payment_status: 'approved' },
    'menunggu',
  );
  assert.equal(waitingAcc.find((t) => t.key === 'acc')?.state, 'active');

  const printing = buildTrackingTimeline(
    {
      ...baseOrder(),
      paid: true,
      payment_status: 'approved',
      status: 'dikerjakan',
      workflow: { ...emptyWorkflow('INT-010126001'), design_stage: 'siap' },
    },
    'disetujui',
  );
  assert.equal(printing.find((t) => t.key === 'printing')?.state, 'active');

  const ready = buildTrackingTimeline(
    {
      ...baseOrder(),
      paid: true,
      payment_status: 'approved',
      status: 'dikerjakan',
      workflow: { ...emptyWorkflow('INT-010126001'), design_stage: 'siap' },
      qc: emptyQcRecord('lolos'),
    },
    'disetujui',
  );
  assert.equal(ready.find((t) => t.key === 'ready')?.state, 'active');

  const done = buildTrackingTimeline(
    {
      ...baseOrder(),
      paid: true,
      payment_status: 'approved',
      status: 'selesai',
      workflow: { ...emptyWorkflow('INT-010126001'), design_stage: 'siap' },
      qc: emptyQcRecord('lolos'),
    },
    'disetujui',
  );
  assert.ok(done.every((t) => t.state === 'done'));
});

test('pesanan batal menandai tahap pertama cancelled', () => {
  const timeline = buildTrackingTimeline({ ...baseOrder(), status: 'batal' }, null);
  assert.equal(timeline[0].state, 'cancelled');
  assert.ok(timeline.slice(1).every((t) => t.state === 'pending'));
});
