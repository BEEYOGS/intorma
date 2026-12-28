/**
 * Jurnal follow-up pelanggan (CRM) — logika murni yang dipakai server & UI.
 *
 * Tujuan: catatan follow-up tidak boleh hilang saat admin pindah perangkat dan
 * tidak boleh menerima data sembarang. Validasi yang sama dijalankan di klien
 * (umpan balik cepat) dan di server (sumber kebenaran).
 */
import { normalizeWA } from './format';
import type { CustomerFollowUp, CustomerFollowUpOutcome } from './types';

export const FOLLOW_UP_OUTCOMES: readonly CustomerFollowUpOutcome[] = [
  'terhubung',
  'minat',
  'tidak_terjawab',
  'tidak_minat',
];

export type FollowUpOutcomeTone = 'neutral' | 'success' | 'warning' | 'danger';

export interface FollowUpOutcomeMeta {
  id: CustomerFollowUpOutcome;
  label: string;
  hint: string;
  tone: FollowUpOutcomeTone;
}

export const FOLLOW_UP_OUTCOME_META: Record<CustomerFollowUpOutcome, FollowUpOutcomeMeta> = {
  terhubung: {
    id: 'terhubung',
    label: 'Terhubung',
    hint: 'Sudah bicara langsung dengan pelanggan.',
    tone: 'neutral',
  },
  minat: {
    id: 'minat',
    label: 'Minat order',
    hint: 'Minta penawaran atau siap membuat pesanan.',
    tone: 'success',
  },
  tidak_terjawab: {
    id: 'tidak_terjawab',
    label: 'Belum dijawab',
    hint: 'Pesan terkirim, belum ada balasan.',
    tone: 'warning',
  },
  tidak_minat: {
    id: 'tidak_minat',
    label: 'Tidak minat',
    hint: 'Minta tidak dihubungi lagi.',
    tone: 'danger',
  },
};

export const FOLLOW_UP_OUTCOME_OPTIONS: readonly FollowUpOutcomeMeta[] = FOLLOW_UP_OUTCOMES.map(
  (id) => FOLLOW_UP_OUTCOME_META[id],
);

export const FOLLOW_UP_NOTE_MAX = 280;
const DAY_MS = 86_400_000;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCustomerFollowUpOutcome(value: unknown): value is CustomerFollowUpOutcome {
  return typeof value === 'string' && (FOLLOW_UP_OUTCOMES as readonly string[]).includes(value);
}

export function followUpOutcomeLabel(value: unknown): string {
  return isCustomerFollowUpOutcome(value) ? FOLLOW_UP_OUTCOME_META[value].label : String(value ?? '-');
}

export interface CustomerFollowUpDraft {
  outcome: CustomerFollowUpOutcome;
  note: string;
  nextFollowUpAt: string | null;
}

export type ParseFollowUpResult =
  | { ok: true; value: CustomerFollowUpDraft }
  | { ok: false; error: string };

function parseNextFollowUpAt(
  raw: unknown,
  now: Date,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const text = String(raw).trim();
  if (!text) return { ok: true, value: null };

  const dateOnly = DATE_ONLY_RE.exec(text);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const utcMs = Date.UTC(year, month - 1, day);
    const date = new Date(utcMs);
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return { ok: false, error: 'Tanggal follow-up berikutnya tidak valid.' };
    }
    // Tanggal saja (input type=date) dibandingkan per hari UTC agar tidak
    // tertolak hanya karena jam server sudah lewat tengah hari.
    const todayKey = new Date(now.getTime()).toISOString().slice(0, 10);
    if (text < todayKey) {
      return { ok: false, error: 'Tanggal follow-up berikutnya tidak boleh di masa lalu.' };
    }
    return { ok: true, value: date.toISOString() };
  }

  const parsedMs = Date.parse(text);
  if (!Number.isFinite(parsedMs)) {
    return { ok: false, error: 'Tanggal follow-up berikutnya tidak valid.' };
  }
  if (parsedMs < now.getTime() - 60_000) {
    return { ok: false, error: 'Tanggal follow-up berikutnya tidak boleh di masa lalu.' };
  }
  return { ok: true, value: new Date(parsedMs).toISOString() };
}

/** Validasi + normalisasi input formulir follow-up; dipakai klien dan server. */
export function parseCustomerFollowUpInput(
  input: unknown,
  now: Date = new Date(),
): ParseFollowUpResult {
  const source =
    input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const outcome = source.outcome;
  if (!isCustomerFollowUpOutcome(outcome)) {
    return { ok: false, error: 'Pilih hasil follow-up yang valid.' };
  }

  const rawNote = source.note;
  const note = rawNote === null || rawNote === undefined ? '' : String(rawNote).trim();
  if (note.length > FOLLOW_UP_NOTE_MAX) {
    return { ok: false, error: `Catatan follow-up maksimal ${FOLLOW_UP_NOTE_MAX} karakter.` };
  }

  const next = parseNextFollowUpAt(
    source.nextFollowUpAt ?? source.next_follow_up_at,
    now,
  );
  if (!next.ok) return next;

  return { ok: true, value: { outcome, note, nextFollowUpAt: next.value } };
}

function timeOf(value: string): number {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Kelompokkan catatan per nomor pelanggan (WA dinormalisasi 62...), terbaru
 * dulu. Tidak memutasi input. Catatan tanpa nomor valid diabaikan.
 */
export function indexCustomerFollowUps(
  records: readonly CustomerFollowUp[],
): Map<string, CustomerFollowUp[]> {
  const map = new Map<string, CustomerFollowUp[]>();
  for (const record of records) {
    const key = normalizeWA(record.customer_wa) || String(record.customer_wa ?? '').trim();
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(record);
    map.set(key, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => {
      const diff = timeOf(b.created_at) - timeOf(a.created_at);
      if (diff !== 0) return diff;
      return String(b.id).localeCompare(String(a.id));
    });
  }
  return map;
}

export interface CustomerFollowUpSummary {
  total: number;
  customers: number;
  overdue: number;
  dueSoon: number;
}

/**
 * Ringkasan jurnal: jumlah catatan, pelanggan unik, dan jadwal berikutnya
 * yang terlambat / jatuh tempo dalam 7 hari. Hanya jadwal TERBARU per pelanggan
 * yang dihitung agar catatan lama yang sudah digantikan tidak memicu alarm.
 */
export function summarizeCustomerFollowUps(
  records: readonly CustomerFollowUp[],
  now: Date = new Date(),
): CustomerFollowUpSummary {
  const nowMs = now.getTime();
  const grouped = indexCustomerFollowUps(records);
  let overdue = 0;
  let dueSoon = 0;
  for (const list of grouped.values()) {
    const latest = list[0];
    if (!latest?.next_follow_up_at) continue;
    const dueMs = timeOf(latest.next_follow_up_at);
    if (!dueMs) continue;
    if (dueMs < nowMs) overdue += 1;
    else if (dueMs <= nowMs + 7 * DAY_MS) dueSoon += 1;
  }
  return {
    total: records.length,
    customers: grouped.size,
    overdue,
    dueSoon,
  };
}
