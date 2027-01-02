/**
 * Mesin SPK Cerdas: triage risiko, saran langkah berikutnya, gerbang tahap,
 * dan rekomendasi desainer berbasis beban kerja.
 *
 * Semua fungsi murni dan deterministik agar dapat diuji tanpa server/DOM.
 * Skor risiko sengaja dapat dijelaskan (faktor + bobot) supaya admin melihat
 * alasan di balik urutan prioritas, bukan sekadar angka hitam.
 */
import type { DesignStage, Order, ProofStatus } from './types';
import { cekKelengkapanSpk } from './spk-completeness';
import { workflowCompletionBlocker } from './workflow';
import { qcCompletionBlocker } from './qc';

export const JAM_MS = 3_600_000;
export const HARI_MS = 24 * JAM_MS;
export const SKOR_KRITIS = 70;
export const SKOR_WASPADA = 40;

export type SpkTingkatRisiko = 'kritis' | 'waspada' | 'aman';

export interface SpkRisikoFaktor {
  kode: string;
  label: string;
  bobot: number;
}

export interface SpkLangkah {
  kode: string;
  label: string;
  selesai: boolean;
  wajib: boolean;
}

export type SpkJenisAksi =
  | 'tutup'
  | 'tugaskan'
  | 'lengkapi'
  | 'mulai'
  | 'kerjakan'
  | 'revisi'
  | 'verifikasi'
  | 'proof'
  | 'pembayaran'
  | 'produksi'
  | 'qc'
  | 'lapangan'
  | 'selesai';

export interface SpkAksiRekomendasi {
  jenis: SpkJenisAksi;
  label: string;
  alasan: string;
  targetStage?: DesignStage;
  bolehLanjut: boolean;
}

export interface BebanDesainer {
  nama: string;
  aktif: number;
  revisi: number;
  mepet: number;
  terlambat: number;
  skorBeban: number;
  alasan: string;
}

export type SaranDesainer = BebanDesainer;

export interface SpkContext {
  now?: number;
  proofStatus?: ProofStatus;
  /** Daftar order aktif untuk menghitung rekomendasi desainer. */
  semuaOrder?: readonly Order[];
}

export interface SpkInsight {
  orderCode: string;
  spkNo: string;
  tahap: DesignStage;
  risiko: number;
  tingkat: SpkTingkatRisiko;
  faktor: SpkRisikoFaktor[];
  alasanUtama: string;
  aksi: SpkAksiRekomendasi;
  langkah: SpkLangkah[];
  kurang: string[];
  sisaJam: number | null;
  terlambat: boolean;
  tanpaPic: boolean;
  saranDesainer: SaranDesainer | null;
}

export interface SpkRingkasan {
  total: number;
  kritis: number;
  waspada: number;
  aman: number;
  terlambat: number;
  mepet72Jam: number;
  tanpaPic: number;
  siapProduksi: number;
  menungguPembayaran: number;
  risikoRataRata: number;
  desainerPalingLonggar: string | null;
}

export interface HasilAnalisisAntrean {
  items: SpkInsight[];
  ringkasan: SpkRingkasan;
  bebanDesainer: BebanDesainer[];
}

export interface GerbangTahap {
  boleh: boolean;
  blockers: string[];
  warnings: string[];
}

function orderAktif(order: Order): boolean {
  return order.status !== 'selesai' && order.status !== 'batal';
}

export function pembayaranTerkonfirmasi(
  order: Pick<Order, 'paid' | 'payment_status'>,
): boolean {
  return order.paid === true || order.payment_status === 'approved';
}

function deadlineMs(order: Order): number | null {
  if (!order.deadline_at) return null;
  const ms = new Date(order.deadline_at).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** Sisa waktu dalam jam; negatif berarti sudah lewat tenggat. */
export function sisaJamSpk(order: Order, now = Date.now()): number | null {
  const ms = deadlineMs(order);
  return ms === null ? null : (ms - now) / JAM_MS;
}

function trimStr(value: unknown): string {
  return String(value ?? '').trim();
}

/** Kelengkapan field dasar SPK (kode, pelanggan, item, qty, tenggat, brief). */
export function kekuranganDasarSpk(order: Order): string[] {
  const wf = order.workflow;
  const qty = order.qty != null && order.qty > 0 ? order.qty : 1;
  const hasil = cekKelengkapanSpk({
    code: wf.spk_no,
    customerName: order.name,
    items: [{ name: order.service_label, qty }],
    deadline: order.deadline_at,
  });
  const kurang = [...hasil.kurang];
  if (!String(order.brief ?? '').trim()) kurang.push('brief');
  return Array.from(new Set(kurang));
}

/** Kelengkapan SPK sesuai tahap: data dasar + syarat desain/verifikasi. */
export function kekuranganSpk(order: Order): string[] {
  const kurang = [...kekuranganDasarSpk(order)];
  const wf = order.workflow;
  const stage = wf.design_stage;
  if (stage !== 'tidak_wajib') {
    if (!trimStr(wf.designer)) kurang.push('desainer/PIC');
    if ((stage === 'verifikasi' || stage === 'siap') && !trimStr(wf.folder_url)) {
      kurang.push('folder kerja');
    }
    if (stage === 'siap') {
      if (!trimStr(wf.preflight_note)) kurang.push('catatan pre-flight');
      if (!wf.verified_at) kurang.push('verifikasi desain');
    }
  }
  return Array.from(new Set(kurang));
}

function faktorRisiko(
  order: Order,
  proofStatus: ProofStatus | undefined,
  now: number,
): SpkRisikoFaktor[] {
  const faktor: SpkRisikoFaktor[] = [];
  const wf = order.workflow;
  const stage = wf.design_stage;
  const sisa = sisaJamSpk(order, now);

  if (sisa !== null) {
    if (sisa < 0) {
      const jamTerlambat = Math.abs(sisa);
      if (jamTerlambat < 24) {
        faktor.push({
          kode: 'terlambat',
          label: 'Lewat tenggat kurang dari 24 jam',
          bobot: 36,
        });
      } else {
        const hari = Math.ceil(jamTerlambat / 24);
        faktor.push({
          kode: 'terlambat',
          label: `Lewat tenggat ${hari} hari`,
          bobot: Math.min(52, 36 + hari * 3),
        });
      }
    } else if (sisa <= 6) {
      faktor.push({ kode: 'deadline-6j', label: 'Tenggat kurang dari 6 jam', bobot: 30 });
    } else if (sisa <= 24) {
      faktor.push({ kode: 'deadline-24j', label: 'Tenggat kurang dari 24 jam', bobot: 24 });
    } else if (sisa <= 72) {
      faktor.push({ kode: 'deadline-72j', label: 'Tenggat kurang dari 3 hari', bobot: 12 });
    }
  } else {
    faktor.push({ kode: 'tanpa-tenggat', label: 'Belum ada tenggat', bobot: 6 });
  }

  const bobotTahap: Record<DesignStage, number> = {
    brief: 10,
    desain: 4,
    verifikasi: 12,
    revisi: 18,
    siap: 0,
    tidak_wajib: 0,
  };
  const labelTahap: Record<DesignStage, string> = {
    brief: 'Desain belum dimulai',
    desain: 'Desain masih dikerjakan',
    verifikasi: 'Menunggu verifikasi desain',
    revisi: 'Revisi desain terbuka',
    siap: '',
    tidak_wajib: '',
  };
  if (bobotTahap[stage] > 0) {
    faktor.push({
      kode: `tahap-${stage}`,
      label: labelTahap[stage],
      bobot: bobotTahap[stage],
    });
  }

  if (stage !== 'tidak_wajib' && !trimStr(wf.designer)) {
    faktor.push({ kode: 'tanpa-pic', label: 'Belum ada desainer/PIC', bobot: 12 });
  }
  if ((stage === 'verifikasi' || stage === 'siap') && !trimStr(wf.folder_url)) {
    faktor.push({ kode: 'tanpa-folder', label: 'Folder kerja belum diisi', bobot: 8 });
  }
  if (stage === 'siap' && !trimStr(wf.preflight_note)) {
    faktor.push({ kode: 'tanpa-preflight', label: 'Catatan pre-flight belum diisi', bobot: 5 });
  }
  if (order.priority === 'urgent') {
    faktor.push({ kode: 'urgent', label: 'Prioritas urgent', bobot: 10 });
  }

  if (!pembayaranTerkonfirmasi(order)) {
    const siapProduksi = stage === 'siap' || stage === 'tidak_wajib';
    const label =
      order.payment_status === 'pending_review'
        ? 'Bukti pembayaran menunggu verifikasi'
        : order.payment_status === 'rejected'
          ? 'Pembayaran ditolak, perlu tindak lanjut'
          : 'Pembayaran belum dikonfirmasi';
    faktor.push({
      kode: 'pembayaran',
      label,
      bobot: siapProduksi ? 26 : 14,
    });
  }

  if (proofStatus === 'revisi') {
    faktor.push({ kode: 'proof-revisi', label: 'Pelanggan meminta revisi proof', bobot: 16 });
  } else if (proofStatus === 'menunggu') {
    faktor.push({ kode: 'proof-menunggu', label: 'Proof menunggu persetujuan pelanggan', bobot: 8 });
  }

  if (order.file_status === 'perlu_follow_up') {
    faktor.push({ kode: 'file-followup', label: 'File perlu follow-up', bobot: 10 });
  } else if (order.file_status === 'belum_ada') {
    faktor.push({ kode: 'file-kosong', label: 'File belum ada', bobot: 8 });
  }

  const qc = order.qc;
  if (qc?.status === 'rework') {
    const berulang = Math.max(0, (qc.rework_count ?? 1) - 1);
    faktor.push({
      kode: 'qc-rework',
      label: `QC rework${qc.rework_count > 1 ? ` (${qc.rework_count}×)` : ''}`,
      bobot: 18 + Math.min(12, berulang * 4),
    });
  } else if ((qc?.rework_count ?? 0) >= 2) {
    faktor.push({
      kode: 'qc-berulang',
      label: `Riwayat rework berulang (${qc.rework_count}×)`,
      bobot: 8,
    });
  }

  if (wf.field?.enabled && wf.field.status !== 'selesai' && wf.field.status !== 'batal') {
    const jadwal = wf.field.scheduled_at ? new Date(wf.field.scheduled_at).getTime() : NaN;
    const terlewat = Number.isFinite(jadwal) && jadwal < now;
    faktor.push({
      kode: 'lapangan',
      label: terlewat ? 'Jadwal lapangan terlewat' : 'Tugas lapangan belum selesai',
      bobot: terlewat ? 14 : 8,
    });
  }

  if (stage !== 'siap' && stage !== 'tidak_wajib') {
    const sentuhWorkflow = wf.updated_at ? new Date(wf.updated_at).getTime() : 0;
    const sentuhOrder = order.updated_at ? new Date(order.updated_at).getTime() : 0;
    const sentuh = Math.max(
      Number.isFinite(sentuhWorkflow) ? sentuhWorkflow : 0,
      Number.isFinite(sentuhOrder) ? sentuhOrder : 0,
    );
    if (sentuh > 0 && now - sentuh > 3 * HARI_MS) {
      faktor.push({
        kode: 'basi',
        label: 'Tidak ada pembaruan lebih dari 3 hari',
        bobot: 6,
      });
    }
  }

  const kurangDasar = kekuranganDasarSpk(order).filter((item) => item !== 'tenggat');
  if (kurangDasar.length > 0) {
    faktor.push({
      kode: 'data-dasar',
      label: `Data dasar SPK belum lengkap: ${kurangDasar.join(', ')}`,
      bobot: Math.min(9, kurangDasar.length * 3),
    });
  }

  return faktor.sort((a, b) => b.bobot - a.bobot || a.label.localeCompare(b.label, 'id'));
}

export function nilaiRisikoSpk(
  order: Order,
  ctx: { now?: number; proofStatus?: ProofStatus } = {},
): { risiko: number; tingkat: SpkTingkatRisiko; faktor: SpkRisikoFaktor[] } {
  if (!orderAktif(order)) {
    return { risiko: 0, tingkat: 'aman', faktor: [] };
  }
  const now = ctx.now ?? Date.now();
  const faktor = faktorRisiko(order, ctx.proofStatus, now);
  const total = Math.min(100, faktor.reduce((sum, item) => sum + item.bobot, 0));
  const tingkat: SpkTingkatRisiko =
    total >= SKOR_KRITIS ? 'kritis' : total >= SKOR_WASPADA ? 'waspada' : 'aman';
  return { risiko: total, tingkat, faktor };
}

export function langkahSpk(order: Order, proofStatus?: ProofStatus): SpkLangkah[] {
  const wf = order.workflow;
  const stage = wf.design_stage;
  const langkah: SpkLangkah[] = [
    {
      kode: 'data',
      label: 'Data dasar SPK lengkap',
      selesai: kekuranganDasarSpk(order).length === 0,
      wajib: true,
    },
  ];
  if (stage !== 'tidak_wajib') {
    langkah.push({
      kode: 'desainer',
      label: 'Desainer/PIC ditugaskan',
      selesai: Boolean(trimStr(wf.designer)),
      wajib: true,
    });
    langkah.push({
      kode: 'folder',
      label: 'Folder kerja tersedia',
      selesai: Boolean(trimStr(wf.folder_url)),
      wajib: stage === 'verifikasi' || stage === 'siap',
    });
    langkah.push({
      kode: 'preflight',
      label: 'Catatan pre-flight diisi',
      selesai: Boolean(trimStr(wf.preflight_note)),
      wajib: stage === 'siap',
    });
  }
  if (proofStatus !== undefined) {
    langkah.push({
      kode: 'proof',
      label: 'Proof disetujui pelanggan',
      selesai: proofStatus === 'disetujui',
      wajib: false,
    });
  }
  langkah.push({
    kode: 'pembayaran',
    label: 'Pembayaran terkonfirmasi',
    selesai: pembayaranTerkonfirmasi(order),
    wajib: stage === 'siap' || stage === 'tidak_wajib',
  });
  if (wf.field?.enabled) {
    langkah.push({
      kode: 'lapangan',
      label: 'Tugas lapangan selesai',
      selesai: wf.field.status === 'selesai',
      wajib: true,
    });
  }
  if (stage === 'siap' || stage === 'tidak_wajib') {
    langkah.push({
      kode: 'verifikasi',
      label: 'Verifikasi desain terkunci',
      selesai: Boolean(wf.verified_at) || stage === 'tidak_wajib',
      wajib: stage === 'siap',
    });
    if (order.qc && order.qc.status !== 'tidak_wajib') {
      langkah.push({
        kode: 'qc',
        label: 'QC akhir lolos',
        selesai: order.qc.status === 'lolos',
        wajib: order.status === 'dikerjakan',
      });
    }
  }
  return langkah;
}

export function cekGerbangTahapSpk(
  order: Order,
  target: DesignStage,
  ctx: { proofStatus?: ProofStatus } = {},
): GerbangTahap {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!orderAktif(order)) {
    return { boleh: false, blockers: ['Pesanan sudah ditutup.'], warnings };
  }
  const wf = order.workflow;
  if (target === wf.design_stage) {
    return { boleh: true, blockers: [], warnings: [] };
  }
  if (target === 'siap') {
    if (!trimStr(wf.designer)) blockers.push('Nama desainer wajib diisi sebelum verifikasi.');
    if (!trimStr(wf.folder_url)) blockers.push('Folder kerja wajib diisi sebelum verifikasi.');
    if (!trimStr(wf.preflight_note)) warnings.push('Catatan pre-flight belum diisi.');
    if (ctx.proofStatus === 'revisi') {
      warnings.push('Pelanggan meminta revisi proof desain.');
    } else if (ctx.proofStatus === 'menunggu') {
      warnings.push('Proof belum disetujui pelanggan.');
    }
    if (!pembayaranTerkonfirmasi(order)) {
      warnings.push('Pembayaran belum terkonfirmasi; produksi tetap tertahan.');
    }
    if (wf.field?.enabled && wf.field.status !== 'selesai') {
      warnings.push('Tugas lapangan belum selesai.');
    }
  }
  if (target === 'revisi' && trimStr(wf.design_note).length < 3) {
    blockers.push('Alasan revisi wajib diisi minimal 3 karakter.');
  }
  return { boleh: blockers.length === 0, blockers, warnings };
}

export function rekomendasiAksiSpk(
  order: Order,
  ctx: { proofStatus?: ProofStatus; saranDesainer?: SaranDesainer | null } = {},
): SpkAksiRekomendasi {
  const wf = order.workflow;
  const stage = wf.design_stage;
  const proof = ctx.proofStatus;

  if (!orderAktif(order)) {
    return {
      jenis: 'tutup',
      label: order.status === 'batal' ? 'Pesanan dibatalkan' : 'Pesanan selesai',
      alasan: 'Tidak ada tindakan lanjutan yang diperlukan.',
      bolehLanjut: false,
    };
  }

  if (stage !== 'tidak_wajib' && !trimStr(wf.designer)) {
    const saran = ctx.saranDesainer;
    return {
      jenis: 'tugaskan',
      label: saran ? `Tugaskan ${saran.nama} sebagai desainer` : 'Tentukan desainer/PIC',
      alasan: saran
        ? saran.alasan
        : 'SPK belum memiliki penanggung jawab desain.',
      bolehLanjut: false,
    };
  }

  switch (stage) {
    case 'brief':
      return {
        jenis: 'mulai',
        label: 'Mulai desain',
        alasan: 'Brief sudah masuk dan desainer siap mengerjakan.',
        targetStage: 'desain',
        bolehLanjut: true,
      };
    case 'desain':
      return {
        jenis: 'kerjakan',
        label: 'Ajukan verifikasi desain',
        alasan: 'Ajukan hasil desain ke verifikasi setelah konsep siap.',
        targetStage: 'verifikasi',
        bolehLanjut: true,
      };
    case 'revisi':
      return {
        jenis: 'revisi',
        label: 'Kirim ulang hasil revisi',
        alasan: 'Revisi desain terbuka dan perlu dikirim ulang untuk verifikasi.',
        targetStage: 'verifikasi',
        bolehLanjut: true,
      };
    case 'verifikasi': {
      if (proof === 'revisi') {
        return {
          jenis: 'proof',
          label: 'Tindak lanjuti revisi proof pelanggan',
          alasan: 'Pelanggan meminta revisi proof sebelum produksi.',
          bolehLanjut: false,
        };
      }
      if (proof === 'menunggu') {
        return {
          jenis: 'proof',
          label: 'Kejar persetujuan proof pelanggan',
          alasan: 'Proof sudah dikirim dan menunggu ACC pelanggan.',
          bolehLanjut: false,
        };
      }
      const gate = cekGerbangTahapSpk(order, 'siap', { proofStatus: proof });
      if (!gate.boleh) {
        return {
          jenis: 'lengkapi',
          label: 'Lengkapi data verifikasi',
          alasan: gate.blockers.join(' '),
          bolehLanjut: false,
        };
      }
      return {
        jenis: 'verifikasi',
        label: 'Verifikasi & siap produksi',
        alasan: 'Syarat verifikasi lengkap; kunci SPK agar siap produksi.',
        targetStage: 'siap',
        bolehLanjut: true,
      };
    }
    case 'siap':
    case 'tidak_wajib': {
      if (!pembayaranTerkonfirmasi(order)) {
        return {
          jenis: 'pembayaran',
          label:
            order.payment_status === 'pending_review'
              ? 'Verifikasi bukti pembayaran'
              : 'Konfirmasi pembayaran sebelum produksi',
          alasan: 'SPK siap, tetapi produksi tertahan sampai pembayaran terkonfirmasi.',
          bolehLanjut: false,
        };
      }
      if (order.status === 'menunggu') {
        return {
          jenis: 'produksi',
          label: 'Lepas ke produksi',
          alasan: 'Pembayaran terkonfirmasi dan SPK sudah siap produksi.',
          bolehLanjut: false,
        };
      }
      const qcBlocker = qcCompletionBlocker(order.qc);
      if (qcBlocker) {
        return {
          jenis: 'qc',
          label: order.qc.status === 'rework' ? 'Selesaikan rework QC' : 'Catat hasil QC akhir',
          alasan: qcBlocker,
          bolehLanjut: false,
        };
      }
      if (wf.field?.enabled && wf.field.status !== 'selesai') {
        return {
          jenis: 'lapangan',
          label: 'Selesaikan tugas lapangan',
          alasan: 'Instalasi/lapangan belum selesai.',
          bolehLanjut: false,
        };
      }
      const blocker = workflowCompletionBlocker(wf);
      if (blocker) {
        return {
          jenis: 'lengkapi',
          label: 'Lengkapi verifikasi SPK',
          alasan: blocker,
          bolehLanjut: false,
        };
      }
      return {
        jenis: 'selesai',
        label: 'Tandai pesanan selesai',
        alasan: 'SPK, pembayaran, QC, dan lapangan sudah beres.',
        bolehLanjut: false,
      };
    }
  }
}

/** Beban kerja tiap desainer untuk SPK aktif; urut dari yang paling longgar. */
export function hitungBebanDesainer(
  orders: readonly Order[],
  now = Date.now(),
): BebanDesainer[] {
  const peta = new Map<
    string,
    { aktif: number; revisi: number; mepet: number; terlambat: number }
  >();
  for (const order of orders) {
    if (!orderAktif(order)) continue;
    const nama = (order.workflow?.designer ?? '').trim();
    if (!nama) continue;
    const entry = peta.get(nama) ?? { aktif: 0, revisi: 0, mepet: 0, terlambat: 0 };
    entry.aktif += 1;
    if (order.workflow.design_stage === 'revisi') entry.revisi += 1;
    const sisa = sisaJamSpk(order, now);
    if (sisa !== null) {
      if (sisa < 0) entry.terlambat += 1;
      else if (sisa <= 72) entry.mepet += 1;
    }
    peta.set(nama, entry);
  }
  const hasil = [...peta.entries()].map(([nama, beban]) => {
    const skorBeban =
      beban.aktif + beban.revisi * 2 + beban.mepet + beban.terlambat * 2;
    return {
      nama,
      ...beban,
      skorBeban,
      alasan: `Beban ${beban.aktif} SPK aktif, ${beban.revisi} revisi, ${beban.mepet} mepet tenggat`,
    };
  });
  return hasil.sort(
    (a, b) =>
      a.skorBeban - b.skorBeban ||
      a.aktif - b.aktif ||
      a.nama.localeCompare(b.nama, 'id'),
  );
}

/** Desainer paling longgar untuk order target (order target tidak dihitung bebannya). */
export function rekomendasiDesainer(
  orders: readonly Order[],
  target: Order | null | undefined,
  now = Date.now(),
): SaranDesainer[] {
  const lain = target ? orders.filter((order) => order.code !== target.code) : orders;
  return hitungBebanDesainer(lain, now);
}

export function analisisSpk(order: Order, ctx: SpkContext = {}): SpkInsight {
  const now = ctx.now ?? Date.now();
  const risiko = nilaiRisikoSpk(order, { now, proofStatus: ctx.proofStatus });
  const aktif = orderAktif(order);
  const tanpaPic =
    order.workflow?.design_stage !== 'tidak_wajib' && !(order.workflow?.designer ?? '').trim();
  const saranDesainer =
    aktif && tanpaPic && ctx.semuaOrder
      ? rekomendasiDesainer(ctx.semuaOrder, order, now)[0] ?? null
      : null;
  const aksi = rekomendasiAksiSpk(order, {
    proofStatus: ctx.proofStatus,
    saranDesainer,
  });
  const sisa = orderAktif(order) ? sisaJamSpk(order, now) : null;
  return {
    orderCode: order.code,
    spkNo: order.workflow.spk_no,
    tahap: order.workflow.design_stage,
    risiko: risiko.risiko,
    tingkat: risiko.tingkat,
    faktor: risiko.faktor,
    alasanUtama: risiko.faktor[0]?.label ?? 'Tidak ada pemicu risiko',
    aksi,
    langkah: langkahSpk(order, ctx.proofStatus),
    kurang: orderAktif(order) ? kekuranganSpk(order) : [],
    sisaJam: sisa === null ? null : Math.round(sisa * 10) / 10,
    terlambat: sisa !== null && sisa < 0,
    tanpaPic: aktif && tanpaPic,
    saranDesainer,
  };
}

export function analisisAntreanSpk(
  orders: readonly Order[],
  ctx: { now?: number; proofStatusByCode?: Record<string, ProofStatus> } = {},
): HasilAnalisisAntrean {
  const now = ctx.now ?? Date.now();
  const proofByCode = ctx.proofStatusByCode ?? {};
  const aktif = orders.filter(orderAktif);
  const byCode = new Map(orders.map((order) => [order.code, order]));
  const bebanDesainer = hitungBebanDesainer(orders, now);
  const items = aktif
    .map((order) =>
      analisisSpk(order, {
        now,
        proofStatus: proofByCode[order.code],
        semuaOrder: orders,
      }),
    )
    .sort((a, b) => {
      if (b.risiko !== a.risiko) return b.risiko - a.risiko;
      const deadlineA = byCode.get(a.orderCode)
        ? deadlineMs(byCode.get(a.orderCode) as Order)
        : null;
      const deadlineB = byCode.get(b.orderCode)
        ? deadlineMs(byCode.get(b.orderCode) as Order)
        : null;
      const da = deadlineA ?? Number.POSITIVE_INFINITY;
      const db = deadlineB ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return a.orderCode.localeCompare(b.orderCode, 'id');
    });

  const jumlah = (predicate: (item: SpkInsight) => boolean) =>
    items.filter(predicate).length;
  const totalRisiko = items.reduce((sum, item) => sum + item.risiko, 0);
  const ringkasan: SpkRingkasan = {
    total: items.length,
    kritis: jumlah((item) => item.tingkat === 'kritis'),
    waspada: jumlah((item) => item.tingkat === 'waspada'),
    aman: jumlah((item) => item.tingkat === 'aman'),
    terlambat: jumlah((item) => item.terlambat),
    mepet72Jam: jumlah(
      (item) => item.sisaJam !== null && item.sisaJam >= 0 && item.sisaJam <= 72,
    ),
    tanpaPic: jumlah((item) => item.tanpaPic),
    siapProduksi: jumlah(
      (item) => item.tahap === 'siap' || item.tahap === 'tidak_wajib',
    ),
    menungguPembayaran: aktif.filter((order) => !pembayaranTerkonfirmasi(order)).length,
    risikoRataRata: items.length === 0 ? 0 : Math.round(totalRisiko / items.length),
    desainerPalingLonggar: bebanDesainer[0]?.nama ?? null,
  };

  return { items, ringkasan, bebanDesainer };
}
