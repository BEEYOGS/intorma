import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SPK_HISTORY_MAX,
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
  assert.doesNotMatch(text, /RIWAYAT TAHAP/);
});

test('perubahan tahap mencatat riwayat server dengan aktor, waktu, dan alasan', () => {
  const t0 = new Date('2026-12-05T10:00:00.000Z').getTime();
  const t1 = new Date('2026-12-05T11:00:00.000Z').getTime();
  const awal = emptyWorkflow('INT-051226001', {
    designer: 'Dinda',
    design_stage: 'brief',
  });

  const keDesain = sanitizeWorkflowPatch(
    { design_stage: 'desain' },
    awal,
    'Yogi',
    'INT-051226001',
    t0,
  );
  assert.equal(typeof keDesain, 'object');
  const wf1 = keDesain as ReturnType<typeof emptyWorkflow>;
  assert.equal(wf1.history.length, 1);
  assert.deepEqual(wf1.history[0], {
    at: '2026-12-05T10:00:00.000Z',
    actor: 'Yogi',
    from: 'brief',
    to: 'desain',
    note: '',
  });

  // Patch tanpa perubahan tahap tidak menambah riwayat.
  const tanpaPindah = sanitizeWorkflowPatch(
    { designer: 'Bagas', design_note: 'Konsep awal' },
    wf1,
    'Yogi',
    'INT-051226001',
    t0 + 1_000,
  );
  assert.equal(typeof tanpaPindah, 'object');
  const wf2 = tanpaPindah as ReturnType<typeof emptyWorkflow>;
  assert.equal(wf2.history.length, 1);
  assert.equal(wf2.designer, 'Bagas');

  const keRevisi = sanitizeWorkflowPatch(
    { design_stage: 'revisi', design_note: 'Ganti warna latar' },
    wf2,
    'Rina',
    'INT-051226001',
    t1,
  );
  assert.equal(typeof keRevisi, 'object');
  const wf3 = keRevisi as ReturnType<typeof emptyWorkflow>;
  assert.equal(wf3.history.length, 2);
  assert.deepEqual(wf3.history[1], {
    at: '2026-12-05T11:00:00.000Z',
    actor: 'Rina',
    from: 'desain',
    to: 'revisi',
    note: 'Ganti warna latar',
  });
});

test('riwayat tidak bisa dipalsukan klien dan dinormalisasi aman', () => {
  const previous = emptyWorkflow('INT-051226001', {
    design_stage: 'desain',
    designer: 'Dinda',
    history: [
      {
        at: '2026-12-05T10:00:00.000Z',
        actor: 'Yogi',
        from: 'brief',
        to: 'desain',
        note: '',
      },
    ],
  });
  const palsu = sanitizeWorkflowPatch(
    {
      designer: 'Bagas',
      history: [
        { at: '2026-12-01T00:00:00.000Z', actor: 'Palsu', from: 'brief', to: 'siap', note: 'x' },
      ],
    },
    previous,
    'Yogi',
    'INT-051226001',
    new Date('2026-12-05T12:00:00.000Z').getTime(),
  );
  assert.equal(typeof palsu, 'object');
  const wf = palsu as ReturnType<typeof emptyWorkflow>;
  assert.equal(wf.history.length, 1);
  assert.equal(wf.history[0].actor, 'Yogi');
  assert.equal(wf.history[0].to, 'desain');

  const normalized = normalizeWorkflow(
    {
      design_stage: 'revisi',
      history: [
        'rusak',
        null,
        { at: 'bukan-tanggal', actor: 'A', from: 'brief', to: 'desain' },
        { at: '2026-12-05T10:00:00.000Z', actor: '', from: null, to: 'brief', note: 'Awal' },
        { at: '2026-12-05T11:00:00.000Z', actor: 'Yogi', from: 'brief', to: 'tidak-ada' },
        { at: '2026-12-05T12:00:00.000Z', actor: 'Yogi', from: 'brief', to: 'desain', extra: 'buang' },
      ],
    },
    'INT-051226001',
  );
  assert.equal(normalized.history.length, 2);
  assert.equal(normalized.history[0].actor, 'admin');
  assert.equal(normalized.history[0].from, null);
  assert.equal(normalized.history[0].note, 'Awal');
  assert.deepEqual(normalized.history[1], {
    at: '2026-12-05T12:00:00.000Z',
    actor: 'Yogi',
    from: 'brief',
    to: 'desain',
    note: '',
  });

  const banyak = normalizeWorkflow(
    {
      history: Array.from({ length: SPK_HISTORY_MAX + 5 }, (_, index) => ({
        at: new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString(),
        actor: 'Yogi',
        from: 'brief',
        to: 'desain',
        note: `event-${index}`,
      })),
    },
    'INT-051226001',
  );
  assert.equal(banyak.history.length, SPK_HISTORY_MAX);
  assert.equal(banyak.history[0].note, 'event-5');
  assert.equal(banyak.history[banyak.history.length - 1].note, `event-${SPK_HISTORY_MAX + 4}`);
});

test('SPK teks memuat prioritas, status bayar, dan riwayat tahap terbaru', () => {
  const wf = emptyWorkflow('INT-051226001', {
    designer: 'Dinda',
    design_stage: 'verifikasi',
    history: [
      {
        at: '2026-12-05T10:00:00.000Z',
        actor: 'Yogi',
        from: 'brief',
        to: 'desain',
        note: '',
      },
      {
        at: '2026-12-05T11:00:00.000Z',
        actor: 'Dinda',
        from: 'desain',
        to: 'verifikasi',
        note: 'Konsep siap dicek',
      },
    ],
  });
  const text = spkText(
    order({
      priority: 'urgent',
      paid: false,
      payment_status: 'pending_review',
      spec_summary: 'Bahan flexi 280gsm',
      file_link: 'https://drive.example/file',
      workflow: wf,
    }),
  );
  assert.match(text, /Prioritas : URGENT/);
  assert.match(text, /Bayar     : Menunggu verifikasi bukti/);
  assert.match(text, /Spesifikasi: Bahan flexi 280gsm/);
  assert.match(text, /RIWAYAT TAHAP/);
  assert.match(text, /Brief masuk → Desain \(Yogi,/);
  assert.match(text, /Desain → Menunggu verifikasi \(Dinda,.*\) — Konsep siap dicek/);
});
