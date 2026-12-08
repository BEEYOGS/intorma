import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyWorkflow,
  normalizeWorkflow,
  sanitizeWorkflowPatch,
  spkText,
  workflowAlerts,
  workflowCompletionBlocker,
  workflowMetrics,
} from './workflow';
import { emptyQcRecord } from './qc';
import type { Order } from './types';

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 1,
    code: 'INT-051226001',
    service_id: 'logo',
    service_label: 'Logo',
    category: 'design',
    name: 'Uji',
    wa: '628123456789',
    brief: 'Brief uji',
    file_link: '',
    qty: null,
    width_cm: null,
    height_cm: null,
    unit_label: 'paket',
    unit_rate: null,
    subtotal: null,
    discount_amount: 0,
    promo_code: '',
    price: 100_000,
    paid: false,
    payment_status: 'none',
    status: 'dikerjakan',
    deadline_at: '2026-12-10T10:00:00.000Z',
    production_tasks: [],
    qc: emptyQcRecord('belum'),
    workflow: emptyWorkflow('INT-051226001'),
    admin_note: '',
    snapshot: null,
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T10:00:00.000Z',
    ...overrides,
  };
}

test('workflow lama dinormalisasi dengan SPK dan tahap brief', () => {
  const wf = normalizeWorkflow({}, 'INT-051226001');
  assert.equal(wf.spk_no, 'SPK-051226001');
  assert.equal(wf.design_stage, 'brief');
  assert.equal(wf.field.enabled, false);
});

test('revisi wajib punya alasan minimal 3 karakter', () => {
  const previous = emptyWorkflow('INT-051226001');
  const error = sanitizeWorkflowPatch(
    { design_stage: 'revisi', design_note: 'x' },
    previous,
    'Yogi',
    'INT-051226001',
  );
  assert.equal(typeof error, 'string');
  assert.match(error as string, /alasan revisi/i);
});

test('verifikasi siap mengunci waktu, aktor, desainer, dan folder', () => {
  const previous = emptyWorkflow('INT-051226001');
  const noDesigner = sanitizeWorkflowPatch(
    { design_stage: 'siap', folder_url: 'https://drive.example/folder' },
    previous,
    'Yogi',
    'INT-051226001',
  );
  assert.equal(typeof noDesigner, 'string');

  const verified = sanitizeWorkflowPatch(
    {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'CMYK 300 dpi, bleed 3 mm',
    },
    previous,
    'Yogi',
    'INT-051226001',
  );
  assert.equal(typeof verified, 'object');
  const wf = verified as ReturnType<typeof emptyWorkflow>;
  assert.equal(wf.design_stage, 'siap');
  assert.equal(wf.verified_by, 'Yogi');
  assert.ok(wf.verified_at);
  assert.equal(workflowCompletionBlocker(wf), null);
});

test('gerbang workflow menolak desain yang belum siap dan lapangan yang belum selesai', () => {
  const wf = emptyWorkflow('INT-051226001');
  assert.match(workflowCompletionBlocker(wf) ?? '', /belum siap/i);
  const ready = emptyWorkflow('INT-051226001', {
    design_stage: 'siap',
    verified_at: '2026-12-05T10:00:00.000Z',
    field: { ...emptyWorkflow('x').field, enabled: true, address: 'Jl. Uji' },
  });
  assert.match(workflowCompletionBlocker(ready) ?? '', /lapangan/i);
});

test('tugas lapangan selesai wajib foto sesudah dan nama penerima', () => {
  const previous = emptyWorkflow('INT-051226001', {
    field: { ...emptyWorkflow('x').field, enabled: true, address: 'Jl. Uji', status: 'dikerjakan' },
  });
  const missing = sanitizeWorkflowPatch(
    { field: { status: 'selesai' } },
    previous,
    'Yogi',
    'INT-051226001',
  );
  assert.equal(typeof missing, 'string');
  assert.match(missing as string, /foto sesudah/i);

  const ok = sanitizeWorkflowPatch(
    {
      field: {
        status: 'selesai',
        after_url: 'https://drive.example/after.jpg',
        signature: 'Pak Budi',
      },
    },
    previous,
    'Yogi',
    'INT-051226001',
  );
  assert.equal(typeof ok, 'object');
  assert.ok((ok as ReturnType<typeof emptyWorkflow>).field.completed_at);
});

test('metrik dan alert workflow membaca deadline serta tahap', () => {
  const now = new Date('2026-12-05T10:00:00.000Z').getTime();
  const orders = [
    order(),
    order({
      code: 'INT-051226002',
      status: 'menunggu',
      deadline_at: '2026-12-06T10:00:00.000Z',
      workflow: emptyWorkflow('INT-051226002', { design_stage: 'revisi', design_note: 'Ganti warna' }),
    }),
    order({ code: 'INT-051226003', status: 'selesai' }),
  ];
  const metrics = workflowMetrics(orders, now);
  assert.equal(metrics.total, 2);
  assert.equal(metrics.revisi, 1);
  assert.equal(metrics.overdue, 0);
  const alerts = workflowAlerts(orders, now);
  assert.ok(alerts.some((alert) => alert.orderCode === 'INT-051226002' && alert.level === 'kritis'));
});

test('SPK teks memuat identitas kerja dan checklist', () => {
  const text = spkText(
    order({
      workflow: emptyWorkflow('INT-051226001', {
        designer: 'Dinda',
        design_stage: 'siap',
        verified_at: '2026-12-05T10:00:00.000Z',
        folder_url: 'https://drive.example/folder',
      }),
    }),
  );
  assert.match(text, /SURAT PERINTAH KERJA/);
  assert.match(text, /SPK-051226001/);
  assert.match(text, /Dinda/);
});
