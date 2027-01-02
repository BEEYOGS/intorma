/**
 * Gerbang quality control akhir.
 *
 * Aturan disimpan sebagai fungsi murni supaya server (penegakan) dan UI
 * (pratinjau/validasi) memakai definisi yang sama:
 * - Pesanan baru mulai dari status `belum`; pesanan lama `tidak_wajib`.
 * - Hanya `lolos` (atau pesanan lama) yang boleh ditutup menjadi selesai.
 * - `rework` wajib punya alasan; setiap perpindahan ke rework menambah hitungan.
 * - Waste dicatat dalam satuan yang bisa dibaca manusia, bukan sekadar angka.
 */
import type { Order, QcRecord, QcStatus, QcWasteUnit } from './types';
import {
  REWORK_TUGAS_MAX,
  buatRework,
  normalisasiTugasRework,
  transisiRework,
} from './rework';

export const QC_STATUSES: readonly QcStatus[] = ['belum', 'lolos', 'rework', 'tidak_wajib'];
export const QC_WASTE_UNITS: readonly QcWasteUnit[] = ['lembar', 'm2', 'pcs', 'gram'];
export const QC_NOTE_MAX = 500;
export const QC_WASTE_NOTE_MAX = 200;
export const QC_WASTE_MAX = 1_000_000;

export interface QcStatusMeta {
  label: string;
  short: string;
  description: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const QC_STATUS_META: Record<QcStatus, QcStatusMeta> = {
  belum: {
    label: 'Belum di-QC',
    short: 'Belum',
    description: 'Hasil pemeriksaan akhir belum dicatat.',
    bgClass: 'bg-[var(--v2-warning-bg)]',
    textClass: 'text-[var(--v2-warning-fg)]',
    borderClass: 'border-[var(--v2-warning-border)]',
  },
  lolos: {
    label: 'Lolos QC',
    short: 'Lolos',
    description: 'Sudah diperiksa dan layak diserahkan.',
    bgClass: 'bg-[var(--v2-success-bg)]',
    textClass: 'text-[var(--v2-success-fg)]',
    borderClass: 'border-[var(--v2-success-border)]',
  },
  rework: {
    label: 'Rework',
    short: 'Rework',
    description: 'Gagal QC; perlu diperbaiki sebelum diserahkan.',
    bgClass: 'bg-[var(--v2-danger-bg)]',
    textClass: 'text-[var(--v2-danger-fg)]',
    borderClass: 'border-[var(--v2-danger-border)]',
  },
  tidak_wajib: {
    label: 'Tidak wajib (pesanan lama)',
    short: 'Lama',
    description: 'Pesanan sebelum gerbang QC aktif; tidak diblokir.',
    bgClass: 'bg-[var(--v2-bg-layer-02)]',
    textClass: 'text-[var(--v2-text-muted)]',
    borderClass: 'border-[var(--v2-border-base)]',
  },
};

export function asQcStatus(raw: unknown): QcStatus | null {
  return typeof raw === 'string' && (QC_STATUSES as readonly string[]).includes(raw)
    ? (raw as QcStatus)
    : null;
}

export function asQcWasteUnit(raw: unknown): QcWasteUnit | null {
  return typeof raw === 'string' && (QC_WASTE_UNITS as readonly string[]).includes(raw)
    ? (raw as QcWasteUnit)
    : null;
}

export function qcWasteLabel(unit: QcWasteUnit | ''): string {
  switch (unit) {
    case 'lembar':
      return 'lembar';
    case 'm2':
      return 'm²';
    case 'pcs':
      return 'pcs';
    case 'gram':
      return 'gram';
    default:
      return '';
  }
}

export function emptyQcRecord(status: QcStatus = 'tidak_wajib'): QcRecord {
  return {
    status,
    note: '',
    waste_qty: null,
    waste_unit: '',
    waste_note: '',
    checked_at: null,
    rework_count: 0,
    rework_tasks: [],
  };
}

function cleanText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function toIso(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Normalisasi data dari JSON lama/kolom baru. Nilai yang tidak dikenal tidak
 * pernah membuat pesanan hilang; fallback-nya adalah `tidak_wajib`.
 */
export function normalizeQcRecord(
  raw: unknown,
  fallback: QcStatus = 'tidak_wajib',
): QcRecord {
  const directStatus = asQcStatus(raw);
  if (directStatus) return emptyQcRecord(directStatus);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyQcRecord(fallback);

  const row = raw as Record<string, unknown>;
  const status = asQcStatus(row.status) ?? fallback;
  let wasteQty: number | null = null;
  if (row.waste_qty !== null && row.waste_qty !== undefined && row.waste_qty !== '') {
    const n = Number(row.waste_qty);
    if (Number.isFinite(n) && n >= 0 && n <= QC_WASTE_MAX) wasteQty = n;
  }
  let wasteUnit: QcWasteUnit | '' = asQcWasteUnit(row.waste_unit) ?? '';
  if (wasteQty === null || wasteQty <= 0) {
    wasteQty = null;
    wasteUnit = '';
  }
  const checkedAt =
    status === 'lolos' || status === 'rework' ? toIso(row.checked_at) : null;
  let reworkCount = Number.isFinite(Number(row.rework_count))
    ? Math.max(0, Math.floor(Number(row.rework_count)))
    : 0;
  if (status === 'rework') reworkCount = Math.max(1, reworkCount);

  return {
    status,
    note: cleanText(row.note, QC_NOTE_MAX),
    waste_qty: wasteQty,
    waste_unit: wasteUnit,
    waste_note: cleanText(row.waste_note, QC_WASTE_NOTE_MAX),
    checked_at: checkedAt,
    rework_count: reworkCount,
    rework_tasks: normalisasiTugasRework(row.rework_tasks),
  };
}

/**
 * Terapkan patch parsial ke catatan QC sebelumnya.
 * Mengembalikan string berisi pesan kesalahan bila patch tidak valid.
 */
export function sanitizeQcPatch(
  input: unknown,
  previous: QcRecord,
  now = Date.now(),
  orderCode = '',
): QcRecord | string {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Data QC tidak valid.';
  }
  const row = input as Record<string, unknown>;
  let status = previous.status;
  if (row.status !== undefined) {
    const parsed = asQcStatus(row.status);
    if (!parsed) return 'Status QC tidak valid.';
    status = parsed;
  }

  let note = previous.note;
  if (row.note !== undefined) {
    if (typeof row.note !== 'string') return 'Catatan QC harus berupa teks.';
    note = cleanText(row.note, QC_NOTE_MAX + 1);
    if (note.length > QC_NOTE_MAX) {
      return `Catatan QC maksimal ${QC_NOTE_MAX} karakter.`;
    }
  }

  let wasteQty = previous.waste_qty;
  if (row.waste_qty !== undefined) {
    if (row.waste_qty === null || row.waste_qty === '') {
      wasteQty = null;
    } else {
      const n = typeof row.waste_qty === 'number' ? row.waste_qty : Number(row.waste_qty);
      if (!Number.isFinite(n) || n < 0 || n > QC_WASTE_MAX) {
        return `Waste harus angka 0–${QC_WASTE_MAX.toLocaleString('id-ID')}.`;
      }
      wasteQty = Math.round(n * 100) / 100;
    }
  }

  let wasteUnit = previous.waste_unit;
  if (row.waste_unit !== undefined) {
    if (row.waste_unit === null || row.waste_unit === '') {
      wasteUnit = '';
    } else {
      const parsed = asQcWasteUnit(row.waste_unit);
      if (!parsed) return 'Satuan waste tidak dikenal.';
      wasteUnit = parsed;
    }
  }

  let wasteNote = previous.waste_note;
  if (row.waste_note !== undefined) {
    if (typeof row.waste_note !== 'string') return 'Catatan waste harus berupa teks.';
    wasteNote = cleanText(row.waste_note, QC_WASTE_NOTE_MAX + 1);
    if (wasteNote.length > QC_WASTE_NOTE_MAX) {
      return `Catatan waste maksimal ${QC_WASTE_NOTE_MAX} karakter.`;
    }
  }

  if (wasteQty !== null && wasteQty <= 0) wasteQty = null;
  if (wasteQty === null) {
    wasteUnit = '';
    wasteNote = '';
  } else if (!wasteUnit) {
    return 'Pilih satuan waste (lembar, m², pcs, atau gram).';
  }

  if (status === 'rework' && note.length < 3) {
    return 'Tulis alasan rework minimal 3 karakter.';
  }

  let checkedAt = previous.checked_at;
  if (status !== 'lolos' && status !== 'rework') {
    checkedAt = null;
  } else if (status !== previous.status || !checkedAt) {
    checkedAt = new Date(now).toISOString();
  }

  let reworkCount = previous.rework_count;
  let reworkTasks = normalisasiTugasRework(previous.rework_tasks, orderCode);
  if (status === 'rework') {
    if (previous.status !== 'rework') reworkCount += 1;
    reworkCount = Math.max(1, reworkCount);
    // Tugas dibuat saat pertama masuk rework (atau untuk data lama yang
    // belum punya tugas); menyimpan ulang rework tidak menggandakan tugas.
    if (previous.status !== 'rework' || reworkTasks.length === 0) {
      const idDasar = `rw-${orderCode || 'order'}-${reworkCount}`;
      const id = reworkTasks.some((tugas) => tugas.id === idDasar)
        ? `${idDasar}-${now}`
        : idDasar;
      const tugasBaru = buatRework({
        id,
        orderCode,
        alasan: note,
        now: new Date(now).toISOString(),
      });
      reworkTasks = [...reworkTasks, tugasBaru].slice(-REWORK_TUGAS_MAX);
    }
  } else if (status === 'lolos') {
    const at = new Date(now).toISOString();
    reworkTasks = reworkTasks.map((tugas) =>
      tugas.status === 'open' || tugas.status === 'in_progress'
        ? transisiRework(tugas, 'done', 'QC lolos', at)
        : tugas,
    );
  }

  return {
    status,
    note,
    waste_qty: wasteQty,
    waste_unit: wasteUnit,
    waste_note: wasteNote,
    checked_at: checkedAt,
    rework_count: reworkCount,
    rework_tasks: reworkTasks,
  };
}

/** Alasan pesanan belum boleh ditutup; null berarti boleh. */
export function qcCompletionBlocker(qc: QcRecord | null | undefined): string | null {
  if (!qc || qc.status === 'lolos' || qc.status === 'tidak_wajib') return null;
  if (qc.status === 'rework') {
    return 'QC masih berstatus rework. Perbaiki dulu, lalu catat QC lolos sebelum menutup pesanan.';
  }
  return 'Catat hasil QC (lolos) sebelum menandai pesanan selesai.';
}

export interface QcMetrics {
  total: number;
  checked: number;
  passed: number;
  rework: number;
  pending: number;
  legacy: number;
  passRate: number;
  waste: Record<QcWasteUnit, number>;
}

/** Ringkasan QC untuk pita kesiapan dan ekspor laporan. */
export function qcMetrics(
  orders: readonly Pick<Order, 'qc'>[],
): QcMetrics {
  const waste: Record<QcWasteUnit, number> = { lembar: 0, m2: 0, pcs: 0, gram: 0 };
  let checked = 0;
  let passed = 0;
  let rework = 0;
  let pending = 0;
  let legacy = 0;

  for (const order of orders) {
    const qc = order.qc;
    const status = qc?.status ?? 'tidak_wajib';
    if (status === 'lolos') {
      checked += 1;
      passed += 1;
    } else if (status === 'rework') {
      checked += 1;
      rework += 1;
    } else if (status === 'belum') {
      pending += 1;
    } else {
      legacy += 1;
    }
    if (qc?.waste_qty && qc.waste_qty > 0 && qc.waste_unit) {
      waste[qc.waste_unit] += qc.waste_qty;
    }
  }

  return {
    total: orders.length,
    checked,
    passed,
    rework,
    pending,
    legacy,
    passRate: checked === 0 ? 0 : Math.round((passed / checked) * 100),
    waste,
  };
}

/** Total waste dalam satu satuan, dibulatkan maksimal dua desimal. */
export function qcWasteTotal(metrics: QcMetrics): Array<{ unit: QcWasteUnit; qty: number }> {
  return QC_WASTE_UNITS.map((unit) => ({
    unit,
    qty: Math.round(metrics.waste[unit] * 100) / 100,
  })).filter((row) => row.qty > 0);
}
