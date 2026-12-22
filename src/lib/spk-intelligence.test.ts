import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HARI_MS,
  JAM_MS,
  analisisAntreanSpk,
  analisisSpk,
  cekGerbangTahapSpk,
  hitungBebanDesainer,
  kekuranganDasarSpk,
  kekuranganSpk,
  langkahSpk,
  nilaiRisikoSpk,
  pembayaranTerkonfirmasi,
  rekomendasiAksiSpk,
  rekomendasiDesainer,
} from './spk-intelligence';
import { emptyWorkflow } from './workflow';
import { emptyQcRecord } from './qc';
import type { Order } from './types';

const NOW = new Date('2026-12-22T10:00:00.000Z').getTime();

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

test('risiko SPK: telat, revisi, tanpa PIC, urgent menjadi kritis dengan faktor terurut', () => {
  const o = order({
    deadline_at: '2026-12-20T10:00:00.000Z',
    priority: 'urgent',
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'revisi',
      design_note: 'Ganti warna latar',
      designer: '',
      folder_url: '',
      preflight_note: '',
    }),
  });
  const hasil = nilaiRisikoSpk(o, { now: NOW });
  assert.equal(hasil.tingkat, 'kritis');
  assert.ok(hasil.risiko >= 70 && hasil.risiko <= 100);
  assert.ok(hasil.faktor.some((f) => f.kode === 'terlambat' && /2 hari/.test(f.label)));
  assert.ok(hasil.faktor.some((f) => f.kode === 'tahap-revisi'));
  assert.ok(hasil.faktor.some((f) => f.kode === 'tanpa-pic'));
  assert.ok(hasil.faktor.some((f) => f.kode === 'urgent'));
  for (let i = 1; i < hasil.faktor.length; i += 1) {
    assert.ok(hasil.faktor[i - 1].bobot >= hasil.faktor[i].bobot, 'faktor harus terurut menurun');
  }
});

test('risiko SPK: pesanan selesai/batal bernilai 0 dan aksi tutup', () => {
  for (const status of ['selesai', 'batal'] as const) {
    const o = order({ status });
    const hasil = nilaiRisikoSpk(o, { now: NOW });
    assert.equal(hasil.risiko, 0);
    assert.equal(hasil.tingkat, 'aman');
    assert.deepEqual(hasil.faktor, []);
    assert.equal(rekomendasiAksiSpk(o).jenis, 'tutup');
  }
});

test('pembayaran: approved atau paid=true dianggap terkonfirmasi; pending_review berlabel jelas', () => {
  const approved = order({ paid: false, payment_status: 'approved' });
  assert.equal(pembayaranTerkonfirmasi(approved), true);
  assert.equal(
    nilaiRisikoSpk(approved, { now: NOW }).faktor.some((f) => f.kode === 'pembayaran'),
    false,
  );
  const legacyPaid = order({ paid: true, payment_status: 'none' });
  assert.equal(pembayaranTerkonfirmasi(legacyPaid), true);

  const pending = order({ paid: false, payment_status: 'pending_review' });
  const hasil = nilaiRisikoSpk(pending, { now: NOW });
  const faktor = hasil.faktor.find((f) => f.kode === 'pembayaran');
  assert.ok(faktor, 'faktor pembayaran harus muncul');
  assert.match(faktor!.label, /menunggu verifikasi/i);
  assert.equal(faktor!.bobot, 26, 'SPK siap tanpa pembayaran berbobot lebih tinggi');
});

test('faktor proof, QC rework berulang, dan file follow-up terbaca', () => {
  const o = order({
    file_status: 'perlu_follow_up',
    status: 'dikerjakan',
    qc: {
      ...emptyQcRecord('rework'),
      note: 'Warna meleset',
      rework_count: 3,
      checked_at: '2026-12-22T09:00:00.000Z',
    },
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'desain',
      designer: 'Dinda',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const hasil = nilaiRisikoSpk(o, { now: NOW, proofStatus: 'revisi' });
  assert.ok(hasil.faktor.some((f) => f.kode === 'proof-revisi'));
  const qc = hasil.faktor.find((f) => f.kode === 'qc-rework');
  assert.ok(qc);
  assert.match(qc!.label, /3×/);
  assert.ok(qc!.bobot > 18);
  assert.ok(hasil.faktor.some((f) => f.kode === 'file-followup'));
});

test('ambang tenggat: <24 jam berbobot 24 dan tanpa tenggat punya faktor sendiri', () => {
  const dekat = order({
    deadline_at: new Date(NOW + 12 * JAM_MS).toISOString(),
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'desain',
      designer: 'Dinda',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const faktorDekat = nilaiRisikoSpk(dekat, { now: NOW }).faktor.find(
    (f) => f.kode === 'deadline-24j',
  );
  assert.equal(faktorDekat?.bobot, 24);

  const tanpaTenggat = order({ deadline_at: null });
  assert.ok(
    nilaiRisikoSpk(tanpaTenggat, { now: NOW }).faktor.some((f) => f.kode === 'tanpa-tenggat'),
  );
});

test('kelengkapan SPK memakai aturan SPK dasar + syarat tahap verifikasi/siap', () => {
  const siapKurang = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: '',
      folder_url: '',
      preflight_note: '',
      verified_at: null,
    }),
  });
  const kurang = kekuranganSpk(siapKurang);
  for (const label of ['desainer/PIC', 'folder kerja', 'catatan pre-flight', 'verifikasi desain']) {
    assert.ok(kurang.includes(label), `harus melaporkan kekurangan: ${label}`);
  }

  const dasarKurang = order({ name: '', brief: '', deadline_at: null });
  const dasar = kekuranganDasarSpk(dasarKurang);
  assert.ok(dasar.includes('nama pelanggan'));
  assert.ok(dasar.includes('tenggat'));
  assert.ok(dasar.includes('brief'));
});

test('gerbang tahap siap: blokir desainer/folder kosong dan beri peringatan proof/bayar/preflight', () => {
  const belumLengkap = order({
    paid: false,
    payment_status: 'none',
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'verifikasi',
      designer: '',
      folder_url: '',
      preflight_note: '',
    }),
  });
  const gate = cekGerbangTahapSpk(belumLengkap, 'siap', {});
  assert.equal(gate.boleh, false);
  assert.ok(gate.blockers.some((b) => /Nama desainer/.test(b)));
  assert.ok(gate.blockers.some((b) => /Folder kerja/.test(b)));
  assert.ok(gate.warnings.some((w) => /pre-flight/i.test(w)));
  assert.ok(gate.warnings.some((w) => /Pembayaran belum/.test(w)));

  const lengkap = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'verifikasi',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'Aman',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const gateProof = cekGerbangTahapSpk(lengkap, 'siap', { proofStatus: 'menunggu' });
  assert.equal(gateProof.boleh, true);
  assert.ok(gateProof.warnings.some((w) => /Proof belum disetujui/.test(w)));

  const selesai = order({ status: 'selesai' });
  assert.equal(cekGerbangTahapSpk(selesai, 'siap').boleh, false);
});

test('rekomendasi aksi mengikuti tahap, proof, pembayaran, QC, dan lapangan', () => {
  const siapCalon = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'verifikasi',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'Aman',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  assert.equal(rekomendasiAksiSpk(siapCalon).targetStage, 'siap');
  assert.equal(rekomendasiAksiSpk(siapCalon, { proofStatus: 'menunggu' }).jenis, 'proof');
  assert.equal(rekomendasiAksiSpk(siapCalon, { proofStatus: 'revisi' }).jenis, 'proof');

  const kurangFolder = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'verifikasi',
      designer: 'Dinda',
      folder_url: '',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const aksiKurang = rekomendasiAksiSpk(kurangFolder);
  assert.equal(aksiKurang.jenis, 'lengkapi');
  assert.equal(aksiKurang.targetStage, undefined);

  const revisi = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'revisi',
      design_note: 'Perbaiki margin',
      designer: 'Dinda',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  assert.equal(rekomendasiAksiSpk(revisi).targetStage, 'verifikasi');

  const tanpaPic = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'brief',
      designer: '',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const aksiTanpaPic = rekomendasiAksiSpk(tanpaPic, {
    saranDesainer: {
      nama: 'Bagas',
      aktif: 1,
      revisi: 0,
      mepet: 0,
      terlambat: 0,
      skorBeban: 1,
      alasan: 'Beban 1 SPK aktif, 0 revisi, 0 mepet tenggat',
    },
  });
  assert.equal(aksiTanpaPic.jenis, 'tugaskan');
  assert.match(aksiTanpaPic.label, /Bagas/);

  const belumBayar = order({ paid: false, payment_status: 'none' });
  assert.equal(rekomendasiAksiSpk(belumBayar).jenis, 'pembayaran');

  const menungguProduksi = order({ status: 'menunggu' });
  assert.equal(rekomendasiAksiSpk(menungguProduksi).jenis, 'produksi');

  const qcBelum = order({ qc: emptyQcRecord('belum') });
  assert.equal(rekomendasiAksiSpk(qcBelum).jenis, 'qc');

  const lapangan = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'Aman',
      verified_at: '2026-12-22T08:00:00.000Z',
      verified_by: 'admin',
      updated_at: '2026-12-22T08:00:00.000Z',
      field: {
        ...emptyWorkflow('x').field,
        enabled: true,
        status: 'dikerjakan',
        address: 'Jl. Uji',
      },
    }),
  });
  assert.equal(rekomendasiAksiSpk(lapangan).jenis, 'lapangan');

  const beres = order({
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'siap',
      designer: 'Dinda',
      folder_url: 'https://drive.example/folder',
      preflight_note: 'Aman',
      verified_at: '2026-12-22T08:00:00.000Z',
      verified_by: 'admin',
      updated_at: '2026-12-22T08:00:00.000Z',
      field: {
        ...emptyWorkflow('x').field,
        enabled: true,
        status: 'selesai',
        address: 'Jl. Uji',
        after_url: 'https://drive.example/after.jpg',
        signature: 'Pak Budi',
      },
    }),
  });
  assert.equal(rekomendasiAksiSpk(beres).jenis, 'selesai');
});

test('beban desainer dan rekomendasi mengutamakan yang paling longgar serta mengecualikan order target', () => {
  const dindaRevisi = order({
    code: 'INT-A',
    deadline_at: new Date(NOW - 2 * JAM_MS).toISOString(),
    workflow: emptyWorkflow('INT-A', {
      designer: 'Dinda',
      design_stage: 'revisi',
      design_note: 'Revisi',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const dindaMepet = order({
    code: 'INT-B',
    deadline_at: new Date(NOW + 12 * JAM_MS).toISOString(),
    workflow: emptyWorkflow('INT-B', {
      designer: 'Dinda',
      design_stage: 'desain',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const bagas = order({
    code: 'INT-C',
    deadline_at: new Date(NOW + 10 * HARI_MS).toISOString(),
    workflow: emptyWorkflow('INT-C', {
      designer: 'Bagas',
      design_stage: 'desain',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const target = order({
    code: 'INT-D',
    deadline_at: new Date(NOW + 10 * HARI_MS).toISOString(),
    workflow: emptyWorkflow('INT-D', {
      designer: '',
      design_stage: 'brief',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });

  const beban = hitungBebanDesainer([dindaRevisi, dindaMepet, bagas, target], NOW);
  assert.equal(beban[0].nama, 'Bagas');
  assert.equal(beban[0].skorBeban, 1);
  const dinda = beban.find((row) => row.nama === 'Dinda');
  assert.ok(dinda);
  assert.equal(dinda!.aktif, 2);
  assert.equal(dinda!.revisi, 1);
  assert.equal(dinda!.mepet, 1);
  assert.equal(dinda!.terlambat, 1);
  assert.equal(dinda!.skorBeban, 7);
  for (let i = 1; i < beban.length; i += 1) {
    assert.ok(beban[i - 1].skorBeban <= beban[i].skorBeban);
  }

  const rekomendasi = rekomendasiDesainer([dindaRevisi, dindaMepet, bagas, target], target, NOW);
  assert.equal(rekomendasi[0].nama, 'Bagas');

  const targetMilikDinda = order({
    code: 'INT-E',
    workflow: emptyWorkflow('INT-E', {
      designer: 'Dinda',
      design_stage: 'desain',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const rekomendasiDinda = rekomendasiDesainer(
    [dindaRevisi, dindaMepet, bagas, targetMilikDinda],
    targetMilikDinda,
    NOW,
  );
  assert.equal(rekomendasiDinda.find((row) => row.nama === 'Dinda')?.aktif, 2);
});

test('analisis antrean mengurutkan risiko, menghitung ringkasan, dan memberi saran desainer', () => {
  const kritis = order({
    code: 'INT-K',
    paid: false,
    payment_status: 'pending_review',
    deadline_at: '2026-12-20T10:00:00.000Z',
    workflow: emptyWorkflow('INT-K', {
      design_stage: 'revisi',
      design_note: 'Ganti warna',
      designer: '',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const waspada = order({
    code: 'INT-W',
    paid: false,
    payment_status: 'none',
    priority: 'urgent',
    deadline_at: new Date(NOW + 24 * JAM_MS).toISOString(),
    workflow: emptyWorkflow('INT-W', {
      design_stage: 'brief',
      designer: 'Dinda',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const aman = order({ code: 'INT-S' });
  const selesai = order({ code: 'INT-DONE', status: 'selesai' });

  const hasil = analisisAntreanSpk([aman, waspada, kritis, selesai], {
    now: NOW,
    proofStatusByCode: { 'INT-W': 'menunggu' },
  });
  assert.deepEqual(
    hasil.items.map((item) => item.orderCode),
    ['INT-K', 'INT-W', 'INT-S'],
  );
  assert.equal(hasil.items[0].tingkat, 'kritis');
  assert.equal(hasil.items[0].risiko, 86);
  assert.equal(hasil.items[1].tingkat, 'waspada');
  assert.equal(hasil.items[1].risiko, 66);
  assert.equal(hasil.items[2].tingkat, 'aman');

  const r = hasil.ringkasan;
  assert.equal(r.total, 3);
  assert.equal(r.kritis, 1);
  assert.equal(r.waspada, 1);
  assert.equal(r.aman, 1);
  assert.equal(r.terlambat, 1);
  assert.equal(r.mepet72Jam, 1);
  assert.equal(r.tanpaPic, 1);
  assert.equal(r.siapProduksi, 1);
  assert.equal(r.menungguPembayaran, 2);
  assert.equal(r.risikoRataRata, 51);
  assert.equal(r.desainerPalingLonggar, 'Dinda');

  const insightKritis = hasil.items[0];
  assert.equal(insightKritis.terlambat, true);
  assert.equal(insightKritis.tanpaPic, true);
  assert.equal(insightKritis.aksi.jenis, 'tugaskan');
  assert.match(insightKritis.aksi.label, /Dinda/);
  assert.equal(hasil.items[1].saranDesainer, null, 'yang sudah punya desainer tidak disarankan ulang');
  assert.equal(insightKritis.sisaJam, -48);
  assert.equal(hasil.items[2].sisaJam, 120);
});

test('checklist SPK menandai langkah wajib dan opsional sesuai tahap', () => {
  const o = order({
    deadline_at: new Date(NOW + 12 * JAM_MS).toISOString(),
    workflow: emptyWorkflow('INT-221226001', {
      design_stage: 'verifikasi',
      designer: 'Dinda',
      folder_url: '',
      preflight_note: '',
      updated_at: '2026-12-22T08:00:00.000Z',
    }),
  });
  const steps = langkahSpk(o, 'menunggu');
  const byKode = Object.fromEntries(steps.map((step) => [step.kode, step]));
  assert.equal(byKode.data.selesai, true);
  assert.equal(byKode.desainer.selesai, true);
  assert.equal(byKode.folder.selesai, false);
  assert.equal(byKode.folder.wajib, true);
  assert.equal(byKode.preflight.wajib, false);
  assert.equal(byKode.proof.selesai, false);
  assert.equal(byKode.proof.wajib, false);
  assert.equal(byKode.pembayaran.selesai, true);

  const insight = analisisSpk(o, { now: NOW });
  assert.equal(insight.tingkat, 'waspada');
  assert.ok(insight.kurang.includes('folder kerja'));
});
