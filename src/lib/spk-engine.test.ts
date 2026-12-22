import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SPK_STAGE_LABEL,
  blokirMulaiProduksi,
  blokirPenyelesaianSpk,
  blokirPerubahanQc,
  evaluasiAntreanSpk,
  evaluasiSpk,
  gerbangSpk,
  proyeksiTahapSpk,
} from './spk-engine';
import { emptyWorkflow } from './workflow';
import { emptyQcRecord } from './qc';
import type { Order, ProductionTask } from './types';

const NOW = new Date('2026-12-22T10:00:00.000Z').getTime();

function task(id: string, done: boolean): ProductionTask {
  return {
    id,
    label: `Tugas ${id}`,
    done,
    done_at: done ? '2026-12-22T09:00:00.000Z' : null,
    created_at: '2026-12-21T09:00:00.000Z',
  };
}

function order(overrides: Partial<Order> = {}): Order {
  const code = overrides.code ?? 'INT-221226001';
  return {
    id: 1,
    code,
    service_id: 'banner',
    service_label: 'Spanduk',
    category: 'print',
    name: 'Budi',
    wa: '628123456789',
    brief: 'Spanduk promo toko',
    file_link: 'https://drive.example/file',
    qty: 2,
    width_cm: 300,
    height_cm: 100,
    unit_label: 'm2',
    unit_rate: 25000,
    subtotal: 750000,
    discount_amount: 0,
    promo_code: '',
    price: 750000,
    paid: true,
    payment_status: 'approved',
    status: 'dikerjakan',
    deadline_at: '2026-12-27T10:00:00.000Z',
    production_tasks: [],
    qc: emptyQcRecord('lolos'),
    workflow: emptyWorkflow(code, {
      designer: 'Dinda',
      design_stage: 'siap',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'CMYK 300 dpi, bleed 3 mm',
      verified_at: '2026-12-22T08:00:00.000Z',
      verified_by: 'admin',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
    admin_note: '',
    snapshot: null,
    created_at: '2026-12-20T08:00:00.000Z',
    updated_at: '2026-12-22T08:00:00.000Z',
    ...overrides,
  };
}

test('proyeksi tahap: tertutup, brief, desain, dan penantian pembayaran', () => {
  assert.equal(proyeksiTahapSpk(order({ status: 'batal' })), 'cancelled');
  assert.equal(proyeksiTahapSpk(order({ status: 'selesai' })), 'done');

  const baru = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'none',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'brief', designer: '' }),
  });
  assert.equal(proyeksiTahapSpk(baru), 'draft');

  const ditugaskan = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'none',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'brief', designer: 'Dinda' }),
  });
  assert.equal(proyeksiTahapSpk(ditugaskan), 'admin_review');

  const desain = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'none',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'desain', designer: 'Dinda' }),
  });
  assert.equal(proyeksiTahapSpk(desain), 'designer_final_check');

  const siapBelumBayar = order({ status: 'menunggu', paid: false, payment_status: 'none' });
  assert.equal(proyeksiTahapSpk(siapBelumBayar), 'invoiced');

  const siapLunas = order({ status: 'menunggu', paid: true, payment_status: 'approved' });
  assert.equal(proyeksiTahapSpk(siapLunas), 'paid');

  const approvedSaja = order({ status: 'menunggu', paid: false, payment_status: 'approved' });
  assert.equal(proyeksiTahapSpk(approvedSaja), 'paid');

  const siapBelumDiverifikasi = order({
    status: 'menunggu',
    paid: true,
    payment_status: 'approved',
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      verified_at: null,
    }),
  });
  assert.equal(
    proyeksiTahapSpk(siapBelumDiverifikasi),
    'designer_final_check',
    'tahap siap tanpa kunci verifikasi belum boleh dianggap siap produksi',
  );

  const revisi = order({
    status: 'revisi',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'revisi', designer: 'Dinda' }),
  });
  assert.equal(proyeksiTahapSpk(revisi), 'designer_final_check');
});

test('proyeksi tahap: produksi, checklist, QC, dan serah terima', () => {
  const belumSiapDikerjakan = order({
    status: 'dikerjakan',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'desain', designer: 'Dinda' }),
  });
  assert.equal(proyeksiTahapSpk(belumSiapDikerjakan), 'designer_final_check');

  const produksi = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true), task('b', false)],
    qc: emptyQcRecord('belum'),
  });
  assert.equal(proyeksiTahapSpk(produksi), 'production');

  const siapQc = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true), task('b', true)],
    qc: emptyQcRecord('belum'),
  });
  assert.equal(proyeksiTahapSpk(siapQc), 'qc');

  const rework = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true)],
    qc: { ...emptyQcRecord('rework'), note: 'Warna meleset' },
  });
  assert.equal(proyeksiTahapSpk(rework), 'production');

  const lolos = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('lolos'),
  });
  assert.equal(proyeksiTahapSpk(lolos), 'pickup');

  const legacyTanpaQc = order({
    status: 'dikerjakan',
    production_tasks: [],
    qc: emptyQcRecord('tidak_wajib'),
  });
  assert.equal(proyeksiTahapSpk(legacyTanpaQc), 'pickup');
});

test('gerbang SPK: lima gerbang dan pesan mengikuti aturan server', () => {
  const tertahan = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'pending_review',
    qc: emptyQcRecord('belum'),
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'brief',
      designer: '',
      field: { ...emptyWorkflow('x').field, enabled: true, status: 'belum' },
    }),
  });
  const gates = gerbangSpk(tertahan, { proofStatus: 'menunggu' });
  const byKode = Object.fromEntries(gates.map((gate) => [gate.kode, gate]));
  assert.equal(gates.length, 5);
  assert.equal(byKode.pembayaran.lolos, false);
  assert.equal(byKode.desain.lolos, false);
  assert.match(byKode.desain.pesan, /Desain belum siap produksi/);
  assert.equal(byKode.proof.lolos, false);
  assert.match(byKode.proof.pesan, /menunggu persetujuan pelanggan/);
  assert.equal(byKode.qc.lolos, false);
  assert.equal(byKode.lapangan.lolos, false);

  const beres = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('lolos'),
  });
  const gatesBeres = gerbangSpk(beres, { proofStatus: 'disetujui' });
  assert.ok(gatesBeres.every((gate) => gate.lolos), 'semua gerbang harus lolos');

  const proofRevisi = gerbangSpk(beres, { proofStatus: 'revisi' }).find(
    (gate) => gate.kode === 'proof',
  );
  assert.equal(proofRevisi?.lolos, false);
  assert.match(proofRevisi?.pesan ?? '', /masih meminta revisi proof/);

  const verifikasiBelumDikunci = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      verified_at: null,
    }),
  });
  const desainGate = gerbangSpk(verifikasiBelumDikunci).find((gate) => gate.kode === 'desain');
  assert.equal(desainGate?.lolos, false);
  assert.match(desainGate?.pesan ?? '', /Verifikasi desain belum dikunci/);

  const tanpaDesain = order({
    status: 'menunggu',
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'tidak_wajib',
      verified_at: null,
    }),
  });
  assert.equal(
    gerbangSpk(tanpaDesain).find((gate) => gate.kode === 'desain')?.lolos,
    true,
  );
});

test('blokir produksi, penyelesaian, dan perubahan QC memakai aturan yang sama', () => {
  assert.match(
    blokirMulaiProduksi({ paid: false, payment_status: 'none' }) ?? '',
    /Pembayaran belum terkonfirmasi/,
  );
  assert.equal(blokirMulaiProduksi({ paid: false, payment_status: 'approved' }), null);
  assert.equal(blokirMulaiProduksi({ paid: true, payment_status: 'none' }), null);

  const beres = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('lolos'),
  });
  assert.equal(blokirPenyelesaianSpk(beres, { proofStatus: 'disetujui' }), null);

  assert.match(
    blokirPenyelesaianSpk(beres, { proofStatus: 'menunggu' }) ?? '',
    /menunggu persetujuan pelanggan/,
  );
  assert.match(
    blokirPenyelesaianSpk(beres, { proofStatus: 'revisi' }) ?? '',
    /masih meminta revisi proof/,
  );
  assert.match(
    blokirPenyelesaianSpk(beres, { proofStatus: 'disetujui', }) || '',
    /^$/,
  );

  const qcBelum = order({ qc: emptyQcRecord('belum') });
  assert.match(blokirPenyelesaianSpk(qcBelum) ?? '', /QC/);

  const desainBelumSiap = order({
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'verifikasi', designer: 'Dinda' }),
  });
  assert.match(blokirPenyelesaianSpk(desainBelumSiap) ?? '', /belum siap produksi/i);

  const lapangan = order({
    status: 'dikerjakan',
    qc: emptyQcRecord('lolos'),
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      verified_at: '2026-12-22T08:00:00.000Z',
      field: { ...emptyWorkflow('x').field, enabled: true, status: 'belum', address: 'Jl. Uji' },
    }),
  });
  assert.match(blokirPenyelesaianSpk(lapangan) ?? '', /lapangan/i);

  const rework = { ...emptyQcRecord('rework'), note: 'Gagal cek' };
  assert.match(
    blokirPerubahanQc({ status: 'selesai' }, rework) ?? '',
    /Ubah status ke Dikerjakan/,
  );
  assert.equal(blokirPerubahanQc({ status: 'selesai' }, emptyQcRecord('lolos')), null);
  assert.equal(blokirPerubahanQc({ status: 'selesai' }, emptyQcRecord('tidak_wajib')), null);
  assert.equal(blokirPerubahanQc({ status: 'dikerjakan' }, rework), null);
  assert.equal(blokirPerubahanQc({ status: 'selesai' }, null), null);
});

test('transisi sah diambil dari state machine, bukan daftar bebas', () => {
  const siapBayar = order({ status: 'menunggu', paid: true, payment_status: 'approved' });
  assert.equal(proyeksiTahapSpk(siapBayar), 'paid');
  const transisiPaid = evaluasiSpk(siapBayar, { now: NOW }).transisiSah;
  assert.deepEqual([...transisiPaid].sort(), ['cancelled', 'designer_final_check']);
  assert.equal(transisiPaid.includes('production' as never), false);
  assert.equal(transisiPaid.includes('done' as never), false);

  const produksi = order({
    status: 'dikerjakan',
    production_tasks: [task('a', false)],
    qc: emptyQcRecord('belum'),
  });
  const itemProduksi = evaluasiSpk(produksi, { now: NOW });
  assert.equal(itemProduksi.tahap, 'production');
  assert.equal(itemProduksi.tahapLabel, SPK_STAGE_LABEL.production);
  assert.deepEqual(
    [...itemProduksi.transisiSah].sort(),
    ['cancelled', 'designer_final_check', 'qc'],
  );

  const pickup = order({
    status: 'dikerjakan',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('lolos'),
  });
  const itemPickup = evaluasiSpk(pickup, { now: NOW });
  assert.equal(itemPickup.tahap, 'pickup');
  assert.equal(itemPickup.progres, 95);
  assert.deepEqual([...itemPickup.transisiSah].sort(), ['cancelled', 'done', 'qc']);

  const selesai = order({ status: 'selesai' });
  assert.deepEqual(evaluasiSpk(selesai, { now: NOW }).transisiSah, []);

  const draft = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'none',
    workflow: emptyWorkflow('INT-221226001', { design_stage: 'brief', designer: '' }),
  });
  assert.deepEqual([...evaluasiSpk(draft, { now: NOW }).transisiSah].sort(), [
    'admin_review',
    'cancelled',
  ]);
});

test('evaluasi SPK: risiko, aksi, blocker, dan peringatan konsisten', () => {
  const siapBelumBayar = order({
    status: 'menunggu',
    paid: false,
    payment_status: 'none',
    qc: emptyQcRecord('belum'),
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: '',
      verified_at: '2026-12-22T08:00:00.000Z',
      verified_by: 'admin',
    }),
  });
  const hasil = evaluasiSpk(siapBelumBayar, { now: NOW });
  assert.equal(hasil.tahap, 'invoiced');
  assert.equal(hasil.progres, 30);
  assert.equal(hasil.aksi.jenis, 'pembayaran');
  assert.ok(hasil.blocker.some((pesan) => /Pembayaran belum terkonfirmasi/.test(pesan)));
  assert.ok(hasil.blocker.some((pesan) => /QC/.test(pesan)));
  assert.deepEqual(hasil.peringatan, ['Catatan pre-flight belum diisi.']);
  assert.ok(hasil.risiko > 0);

  const selesai = evaluasiSpk(order({ status: 'selesai' }), { now: NOW });
  assert.equal(selesai.tahap, 'done');
  assert.equal(selesai.progres, 100);
  assert.deepEqual(selesai.blocker, []);
  assert.deepEqual(selesai.peringatan, []);
});

test('evaluasi antrean: hanya pesanan aktif, urut risiko, dan ringkasan per tahap', () => {
  const draft = order({
    code: 'INT-T1',
    paid: false,
    payment_status: 'none',
    status: 'menunggu',
    deadline_at: '2026-12-30T10:00:00.000Z',
    workflow: emptyWorkflow('INT-T1', { design_stage: 'brief', designer: '' }),
  });
  const siapBayar = order({
    code: 'INT-T2',
    status: 'menunggu',
    deadline_at: '2026-12-29T10:00:00.000Z',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('belum'),
  });
  const produksi = order({
    code: 'INT-T3',
    status: 'dikerjakan',
    deadline_at: '2026-12-28T10:00:00.000Z',
    production_tasks: [task('a', true), task('b', false)],
    qc: emptyQcRecord('belum'),
  });
  const qc = order({
    code: 'INT-T4',
    status: 'dikerjakan',
    deadline_at: '2026-12-23T10:00:00.000Z',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('belum'),
  });
  const pickup = order({
    code: 'INT-T5',
    status: 'dikerjakan',
    deadline_at: '2026-12-22T20:00:00.000Z',
    production_tasks: [task('a', true)],
    qc: emptyQcRecord('lolos'),
  });
  const selesai = order({ code: 'INT-T6', status: 'selesai' });
  const batal = order({ code: 'INT-T7', status: 'batal' });

  const hasil = evaluasiAntreanSpk([draft, siapBayar, produksi, qc, pickup, selesai, batal], {
    now: NOW,
    proofStatusByCode: { 'INT-T2': 'menunggu' },
  });
  assert.equal(hasil.generatedAt, new Date(NOW).toISOString());
  assert.equal(hasil.ringkasan.total, 5);
  assert.equal(hasil.items.length, 5);
  assert.equal(hasil.ringkasan.perTahap.draft, 1);
  assert.equal(hasil.ringkasan.perTahap.paid, 1);
  assert.equal(hasil.ringkasan.perTahap.production, 1);
  assert.equal(hasil.ringkasan.perTahap.qc, 1);
  assert.equal(hasil.ringkasan.perTahap.pickup, 1);
  assert.equal(hasil.ringkasan.perTahap.done, 0);
  assert.equal(hasil.ringkasan.perTahap.cancelled, 0);
  assert.equal(hasil.ringkasan.siapProduksi, 1);
  assert.equal(hasil.ringkasan.terblokir, 4, 'hanya pesanan siap serah terima yang tanpa blocker');
  const t5 = hasil.items.find((item) => item.orderCode === 'INT-T5');
  assert.ok(t5);
  assert.deepEqual(t5!.blocker, [], 'tahap pickup dengan QC lolos tidak punya blocker');

  for (let i = 1; i < hasil.items.length; i += 1) {
    assert.ok(
      hasil.items[i - 1].risiko >= hasil.items[i].risiko,
      'antrean mesin harus terurut risiko menurun',
    );
  }
  const t2 = hasil.items.find((item) => item.orderCode === 'INT-T2');
  assert.ok(t2);
  assert.equal(t2!.tahap, 'paid');
  assert.ok(t2!.blocker.some((pesan) => /Proof desain terbaru masih menunggu/.test(pesan)));
});
