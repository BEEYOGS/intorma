/**
 * Workflow internal: SPK desain → verifikasi pre-flight → produksi → QC,
 * plus tugas lapangan. Semua logika murni agar bisa diuji tanpa server.
 */
import type {
  DesignStage,
  FieldStatus,
  FieldTask,
  Order,
  OrderWorkflow,
  SpkHistoryEvent,
} from './types';
import { buildDriveFolderName } from './spk-folder';

export const DESIGN_NOTE_MAX = 600;
export const PREFLIGHT_NOTE_MAX = 500;
export const VENDOR_NOTE_MAX = 300;
export const FOLDER_URL_MAX = 500;
export const SPK_HISTORY_MAX = 40;
export const SPK_HISTORY_NOTE_MAX = 200;
export const SPK_HISTORY_ACTOR_MAX = 80;
export const SPK_TEXT_HISTORY_LIMIT = 10;

export const DESIGN_STAGES = [
  { value: 'brief', label: 'Brief masuk', tone: 'neutral' },
  { value: 'desain', label: 'Desain', tone: 'blue' },
  { value: 'verifikasi', label: 'Menunggu verifikasi', tone: 'amber' },
  { value: 'revisi', label: 'Revisi desain', tone: 'rose' },
  { value: 'siap', label: 'Siap produksi', tone: 'emerald' },
  { value: 'tidak_wajib', label: 'Tanpa desain', tone: 'neutral' },
] as const satisfies ReadonlyArray<{ value: DesignStage; label: string; tone: string }>;

export const FIELD_STATUSES = [
  { value: 'belum', label: 'Belum dijadwalkan' },
  { value: 'dijadwalkan', label: 'Dijadwalkan' },
  { value: 'berangkat', label: 'Berangkat' },
  { value: 'dikerjakan', label: 'Dikerjakan' },
  { value: 'selesai', label: 'Selesai' },
  { value: 'batal', label: 'Batal' },
] as const satisfies ReadonlyArray<{ value: FieldStatus; label: string }>;

const DESIGN_VALUES = new Set<string>(DESIGN_STAGES.map((stage) => stage.value));
const FIELD_VALUES = new Set<string>(FIELD_STATUSES.map((status) => status.value));

export function asDesignStage(value: unknown): DesignStage | null {
  return typeof value === 'string' && DESIGN_VALUES.has(value)
    ? (value as DesignStage)
    : null;
}

export function asFieldStatus(value: unknown): FieldStatus | null {
  return typeof value === 'string' && FIELD_VALUES.has(value)
    ? (value as FieldStatus)
    : null;
}

export function designStageLabel(stage: DesignStage): string {
  return DESIGN_STAGES.find((entry) => entry.value === stage)?.label ?? stage;
}

export function fieldStatusLabel(status: FieldStatus): string {
  return FIELD_STATUSES.find((entry) => entry.value === status)?.label ?? status;
}

function clean(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeIso(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Href yang aman untuk dibuka di tab baru; path share SMB hanya untuk disalin. */
export function folderHref(value: string): string | null {
  return isHttpUrl(value) ? value : null;
}

export function emptyFieldTask(): FieldTask {
  return {
    enabled: false,
    status: 'belum',
    scheduled_at: null,
    crew: '',
    address: '',
    contact_name: '',
    note: '',
    before_url: '',
    after_url: '',
    signature: '',
    completed_at: null,
  };
}

export function emptyWorkflow(code: string, overrides: Partial<OrderWorkflow> = {}): OrderWorkflow {
  return {
    spk_no: `SPK-${code.replace(/^INT-/, '')}`,
    designer: '',
    design_stage: 'brief',
    design_note: '',
    folder_url: '',
    preflight_note: '',
    verified_at: null,
    verified_by: '',
    field: emptyFieldTask(),
    history: [],
    updated_at: null,
    ...overrides,
  };
}

function normalizeHistory(raw: unknown): SpkHistoryEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: SpkHistoryEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const at = normalizeIso(row.at);
    const to = asDesignStage(row.to);
    if (!at || !to) continue;
    const fromRaw = row.from;
    const from =
      fromRaw === null || fromRaw === undefined
        ? null
        : asDesignStage(fromRaw);
    if (fromRaw !== null && fromRaw !== undefined && !from) continue;
    out.push({
      at,
      actor: clean(row.actor, SPK_HISTORY_ACTOR_MAX) || 'admin',
      from,
      to,
      note: clean(row.note, SPK_HISTORY_NOTE_MAX),
    });
  }
  return out.slice(-SPK_HISTORY_MAX);
}

function normalizeField(raw: unknown): FieldTask {
  const row = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const status = asFieldStatus(row.status) ?? 'belum';
  const enabled = row.enabled === true || status !== 'belum';
  return {
    enabled,
    status,
    scheduled_at: normalizeIso(row.scheduled_at),
    crew: clean(row.crew, 120),
    address: clean(row.address, 300),
    contact_name: clean(row.contact_name, 80),
    note: clean(row.note, 400),
    before_url: clean(row.before_url, FOLDER_URL_MAX),
    after_url: clean(row.after_url, FOLDER_URL_MAX),
    signature: clean(row.signature, 80),
    completed_at: normalizeIso(row.completed_at),
  };
}

/** Menyelamatkan data lama yang belum punya workflow. */
export function normalizeWorkflow(raw: unknown, code: string): OrderWorkflow {
  const base = emptyWorkflow(code);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const row = raw as Record<string, unknown>;
  const stage = asDesignStage(row.design_stage) ?? base.design_stage;
  return {
    spk_no: clean(row.spk_no, 60) || base.spk_no,
    designer: clean(row.designer, 80),
    design_stage: stage,
    design_note: clean(row.design_note, DESIGN_NOTE_MAX),
    folder_url: clean(row.folder_url, FOLDER_URL_MAX),
    preflight_note: clean(row.preflight_note, PREFLIGHT_NOTE_MAX),
    verified_at: normalizeIso(row.verified_at),
    verified_by: clean(row.verified_by, 80),
    field: normalizeField(row.field),
    history: normalizeHistory(row.history),
    updated_at: normalizeIso(row.updated_at),
  };
}

function fieldPatch(
  input: Record<string, unknown>,
  previous: FieldTask,
  now: number,
): FieldTask | string {
  const next: FieldTask = { ...previous };
  if (typeof input.enabled === 'boolean') next.enabled = input.enabled;
  if (input.status !== undefined) {
    const status = asFieldStatus(input.status);
    if (!status) return 'Status tim lapangan tidak valid.';
    next.status = status;
  }
  if (input.scheduled_at !== undefined) {
    next.scheduled_at = normalizeIso(input.scheduled_at);
    if (input.scheduled_at && !next.scheduled_at) return 'Jadwal lapangan tidak valid.';
  }
  if (input.crew !== undefined) next.crew = clean(input.crew, 120);
  if (input.address !== undefined) next.address = clean(input.address, 300);
  if (input.contact_name !== undefined) next.contact_name = clean(input.contact_name, 80);
  if (input.note !== undefined) next.note = clean(input.note, 400);
  if (input.before_url !== undefined) next.before_url = clean(input.before_url, FOLDER_URL_MAX);
  if (input.after_url !== undefined) next.after_url = clean(input.after_url, FOLDER_URL_MAX);
  if (input.signature !== undefined) next.signature = clean(input.signature, 80);

  if (next.before_url && !isHttpUrl(next.before_url)) {
    return 'Foto sebelum harus berupa tautan http(s).';
  }
  if (next.after_url && !isHttpUrl(next.after_url)) {
    return 'Foto sesudah harus berupa tautan http(s).';
  }
  if (next.enabled && next.status !== 'belum' && next.status !== 'batal' && !next.address) {
    return 'Alamat lokasi wajib diisi untuk tugas lapangan.';
  }
  if (next.status === 'selesai') {
    if (!next.after_url) return 'Foto sesudah wajib dilampirkan sebelum tugas lapangan selesai.';
    if (next.signature.length < 2) return 'Nama penerima/tanda tangan wajib diisi.';
    next.completed_at = next.completed_at ?? new Date(now).toISOString();
  } else {
    next.completed_at = null;
  }
  return next;
}

/**
 * Validasi patch workflow. Mengembalikan workflow baru atau pesan galat.
 * Verifikasi hanya boleh disahkan bila desainer, folder kerja, dan pre-flight siap.
 */
export function sanitizeWorkflowPatch(
  input: unknown,
  previous: OrderWorkflow,
  actor: string,
  code: string,
  now = Date.now(),
): OrderWorkflow | string {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Data workflow tidak valid.';
  }
  const row = input as Record<string, unknown>;
  const next = normalizeWorkflow(previous, code);
  const previousStage = next.design_stage;

  if (row.designer !== undefined) next.designer = clean(row.designer, 80);
  if (row.design_note !== undefined) next.design_note = clean(row.design_note, DESIGN_NOTE_MAX);
  if (row.preflight_note !== undefined) next.preflight_note = clean(row.preflight_note, PREFLIGHT_NOTE_MAX);
  if (row.folder_url !== undefined) next.folder_url = clean(row.folder_url, FOLDER_URL_MAX);

  if (row.design_stage !== undefined) {
    const stage = asDesignStage(row.design_stage);
    if (!stage) return 'Tahap desain tidak valid.';
    next.design_stage = stage;
  }

  if (next.design_stage === 'revisi' && next.design_note.length < 3) {
    return 'Alasan revisi wajib diisi minimal 3 karakter.';
  }
  if (next.design_stage === 'siap') {
    if (!next.designer) return 'Nama desainer wajib diisi sebelum verifikasi.';
    if (!next.folder_url) return 'Folder kerja wajib diisi sebelum verifikasi.';
    if (!next.verified_at) {
      next.verified_at = new Date(now).toISOString();
      next.verified_by = clean(actor, 80) || 'admin';
    }
  } else if (next.design_stage !== 'tidak_wajib') {
    next.verified_at = null;
    next.verified_by = '';
  }

  if (row.field !== undefined) {
    if (!row.field || typeof row.field !== 'object' || Array.isArray(row.field)) {
      return 'Data tugas lapangan tidak valid.';
    }
    const field = fieldPatch(row.field as Record<string, unknown>, next.field, now);
    if (typeof field === 'string') return field;
    next.field = field;
  }

  // Riwayat tahap dikendalikan server: patch klien tidak boleh memalsukan riwayat.
  // Setiap perubahan tahap menambah satu event dengan aktor dan waktu server.
  if (next.design_stage !== previousStage) {
    next.history = [
      ...(next.history ?? []),
      {
        at: new Date(now).toISOString(),
        actor: clean(actor, SPK_HISTORY_ACTOR_MAX) || 'admin',
        from: previousStage,
        to: next.design_stage,
        note: clean(
          row.design_note !== undefined ? row.design_note : next.design_note,
          SPK_HISTORY_NOTE_MAX,
        ),
      },
    ].slice(-SPK_HISTORY_MAX);
  }

  next.updated_at = new Date(now).toISOString();
  return next;
}

/** Gerbang sebelum status pesanan boleh menjadi 'selesai'. */
export function workflowCompletionBlocker(workflow: OrderWorkflow | null | undefined): string | null {
  if (!workflow) return 'Workflow desain/SPK belum diisi.';
  if (workflow.design_stage === 'tidak_wajib') {
    return workflow.field.enabled && workflow.field.status !== 'selesai'
      ? 'Tim lapangan belum menyelesaikan pekerjaan.'
      : null;
  }
  if (workflow.design_stage !== 'siap') {
    return `Desain belum siap produksi (tahap: ${designStageLabel(workflow.design_stage)}).`;
  }
  if (!workflow.verified_at) return 'Verifikasi desain belum dikunci.';
  if (workflow.field.enabled && workflow.field.status !== 'selesai') {
    return 'Tim lapangan belum menyelesaikan pekerjaan.';
  }
  return null;
}

export interface WorkflowAlert {
  orderCode: string;
  level: 'kritis' | 'peringatan' | 'info';
  message: string;
}

/** Peringatan pre-flight sebelum desain masuk produksi (SLA dapat dikonfigurasi Owner). */
export function workflowAlerts(
  orders: readonly Order[],
  now = Date.now(),
  options?: { criticalHours?: number; warningHours?: number },
): WorkflowAlert[] {
  const criticalHours = Math.max(1, Number(options?.criticalHours ?? 24));
  const warningHours = Math.max(criticalHours, Number(options?.warningHours ?? 72));
  const alerts: WorkflowAlert[] = [];
  for (const order of orders) {
    if (order.status === 'selesai' || order.status === 'batal') continue;
    const workflow = order.workflow;
    const remaining = order.deadline_at
      ? new Date(order.deadline_at).getTime() - now
      : Number.POSITIVE_INFINITY;
    if (workflow.design_stage === 'revisi') {
      alerts.push({ orderCode: order.code, level: 'kritis', message: `Revisi desain: ${order.code}` });
    }
    if (workflow.design_stage === 'verifikasi' && remaining < criticalHours * 3_600_000) {
      alerts.push({ orderCode: order.code, level: 'kritis', message: `Verifikasi mepet deadline: ${order.code}` });
    }
    if (
      workflow.design_stage !== 'siap' &&
      workflow.design_stage !== 'tidak_wajib' &&
      remaining < warningHours * 3_600_000
    ) {
      const daysLabel = warningHours % 24 === 0 ? `${warningHours / 24} hari` : `${warningHours} jam`;
      alerts.push({ orderCode: order.code, level: 'peringatan', message: `Desain belum siap, deadline < ${daysLabel}: ${order.code}` });
    }
    if (workflow.field.enabled && workflow.field.status === 'dijadwalkan' && workflow.field.scheduled_at) {
      const schedule = new Date(workflow.field.scheduled_at).getTime() - now;
      if (schedule >= 0 && schedule < 24 * 3_600_000) {
        alerts.push({ orderCode: order.code, level: 'info', message: `Tim lapangan berangkat < 24 jam: ${order.code}` });
      }
    }
  }
  return alerts.sort((a, b) => {
    const rank = { kritis: 0, peringatan: 1, info: 2 };
    return rank[a.level] - rank[b.level];
  });
}

export interface WorkflowMetrics {
  total: number;
  brief: number;
  desain: number;
  verifikasi: number;
  revisi: number;
  siap: number;
  tanpaDesain: number;
  belumAdaDesainer: number;
  fieldAktif: number;
  overdue: number;
}

export function workflowMetrics(orders: readonly Order[], now = Date.now()): WorkflowMetrics {
  const metrics: WorkflowMetrics = {
    total: 0,
    brief: 0,
    desain: 0,
    verifikasi: 0,
    revisi: 0,
    siap: 0,
    tanpaDesain: 0,
    belumAdaDesainer: 0,
    fieldAktif: 0,
    overdue: 0,
  };
  for (const order of orders) {
    if (order.status === 'selesai' || order.status === 'batal') continue;
    metrics.total += 1;
    const stage = order.workflow.design_stage;
    if (stage === 'brief') metrics.brief += 1;
    if (stage === 'desain') metrics.desain += 1;
    if (stage === 'verifikasi') metrics.verifikasi += 1;
    if (stage === 'revisi') metrics.revisi += 1;
    if (stage === 'siap') metrics.siap += 1;
    if (stage === 'tidak_wajib') metrics.tanpaDesain += 1;
    if (!order.workflow.designer && stage !== 'tidak_wajib') metrics.belumAdaDesainer += 1;
    if (order.workflow.field.enabled && order.workflow.field.status !== 'selesai') metrics.fieldAktif += 1;
    if (order.deadline_at && new Date(order.deadline_at).getTime() < now) metrics.overdue += 1;
  }
  return metrics;
}

function sizeText(order: Order): string {
  if (order.width_cm && order.height_cm) return `${order.width_cm} x ${order.height_cm} cm`;
  if (order.qty) return `${order.qty} ${order.unit_label}`;
  return '-';
}

function paymentText(order: Order): string {
  if (order.paid || order.payment_status === 'approved') return 'Terkonfirmasi';
  if (order.payment_status === 'pending_review') return 'Menunggu verifikasi bukti';
  if (order.payment_status === 'rejected') return 'Ditolak';
  return 'Belum dikonfirmasi';
}

/** Lembar SPK teks polos; bisa diunduh/ditempel ke folder kerja. */
export function spkText(order: Order): string {
  const wf = order.workflow;
  const history = wf.history ?? [];
  const historyLines =
    history.length > 0
      ? [
          '',
          'RIWAYAT TAHAP',
          ...history.slice(-SPK_TEXT_HISTORY_LIMIT).map((event) => {
            const perpindahan =
              event.from && event.from !== event.to
                ? `${designStageLabel(event.from)} → ${designStageLabel(event.to)}`
                : designStageLabel(event.to);
            const waktu = new Date(event.at).toLocaleString('id-ID');
            return `- ${perpindahan} (${event.actor}, ${waktu})${event.note ? ` — ${event.note}` : ''}`;
          }),
        ]
      : [];
  const folderName =
    order.drive_folder_name || buildDriveFolderName(order.name, order.designer_code || wf.designer);
  return [
    'IN.TORMA — SURAT PERINTAH KERJA',
    `SPK       : ${wf.spk_no}`,
    `Pesanan   : ${order.code}`,
    `Folder    : ${folderName}`,
    `Layanan   : ${order.service_label}`,
    `Pelanggan : ${order.name} (${order.wa})`,
    `Prioritas : ${order.priority === 'urgent' ? 'URGENT' : 'Normal'}`,
    `Bayar     : ${paymentText(order)}`,
    `Spesifikasi: ${order.spec_summary || '-'}`,
    `File      : ${order.file_link || '-'}`,
    `Ukuran    : ${sizeText(order)}`,
    `Deadline  : ${order.deadline_at ? new Date(order.deadline_at).toLocaleString('id-ID') : '-'}`,
    `Desainer  : ${wf.designer || '-'}`,
    `Tahap     : ${designStageLabel(wf.design_stage)}`,
    `Folder    : ${wf.folder_url || '-'}`,
    `Pre-flight: ${wf.preflight_note || '-'}`,
    '',
    'BRIEF',
    order.brief || '-',
    '',
    'CATATAN DESAIN',
    wf.design_note || '-',
    '',
    'CHECKLIST PRODUKSI',
    ...(order.production_tasks ?? []).map((task) => `[${task.done ? 'x' : ' '}] ${task.label}`),
    '',
    'QC',
    `Status: ${order.qc.status} — ${order.qc.note || '-'}`,
    ...historyLines,
  ].join('\n');
}
