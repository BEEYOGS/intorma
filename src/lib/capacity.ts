import type { OrderStatus } from './types';

/** Status yang masih memakan kapasitas produksi. */
export const ACTIVE_STATUSES: readonly OrderStatus[] = ['menunggu', 'dikerjakan', 'revisi'];

export interface CapacityOrder {
  status: OrderStatus;
  deadline_at: string | null;
  updated_at?: string;
  created_at?: string;
}

export interface CapacityOptions {
  now?: Date;
  /** Kapasitas produksi harian yang direncanakan (pesanan/hari). */
  dailyCapacity?: number;
  /** Jendela histori untuk mengukur laju penyelesaian. */
  lookbackDays?: number;
}

export type CapacityTone = 'tenang' | 'seimbang' | 'padat';

export interface StudioCapacity {
  active: number;
  overdue: number;
  dueToday: number;
  dueSoon: number;
  completedRecent: number;
  /** Rata-rata pesanan selesai per hari pada jendela histori. */
  throughputPerDay: number;
  /** Perkiraan hari untuk menghabiskan antrean aktif. */
  backlogDays: number;
  loadPercent: number;
  tone: CapacityTone;
  /** Laju selesai di bawah 60% kapasitas harian yang direncanakan. */
  belowPlan: boolean;
  updatedAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Ringkas beban studio dari daftar pesanan.
 *
 * Definisi metrik dibuat saling lepas:
 * - overdue  : tenggat sudah lewat
 * - dueToday : tenggat hari ini tetapi belum lewat
 * - dueSoon  : tenggat besok sampai 3 hari ke depan
 * Backlog memakai kapasitas harian yang direncanakan; laju penyelesaian
 * nyata ditampilkan terpisah agar selisih rencana vs realisasi terlihat.
 */
export function studioCapacity(
  orders: readonly CapacityOrder[],
  options: CapacityOptions = {},
): StudioCapacity {
  const now = options.now ?? new Date();
  const dailyCapacity = Math.max(1, options.dailyCapacity ?? 6);
  const lookbackDays = Math.max(1, options.lookbackDays ?? 14);
  const todayStart = startOfDay(now).getTime();
  const tomorrowStart = todayStart + DAY_MS;
  const soonEnd = tomorrowStart + 3 * DAY_MS;
  const historyStart = now.getTime() - lookbackDays * DAY_MS;

  let active = 0;
  let overdue = 0;
  let dueToday = 0;
  let dueSoon = 0;
  let completedRecent = 0;

  for (const order of orders) {
    const isActive = ACTIVE_STATUSES.includes(order.status);
    if (isActive) {
      active += 1;
      const deadline = parseDate(order.deadline_at);
      if (deadline) {
        const time = deadline.getTime();
        if (time < now.getTime()) overdue += 1;
        else if (time < tomorrowStart) dueToday += 1;
        else if (time < soonEnd) dueSoon += 1;
      }
    } else if (order.status === 'selesai') {
      const finished = parseDate(order.updated_at ?? order.created_at);
      if (finished && finished.getTime() >= historyStart) completedRecent += 1;
    }
  }

  const throughputPerDay = round(completedRecent / lookbackDays, 2);
  const loadPercent = Math.min(999, Math.round((active / dailyCapacity) * 100));
  const tone: CapacityTone = loadPercent < 60 ? 'tenang' : loadPercent <= 100 ? 'seimbang' : 'padat';
  const belowPlan = completedRecent > 0 && throughputPerDay < dailyCapacity * 0.6;

  return {
    active,
    overdue,
    dueToday,
    dueSoon,
    completedRecent,
    throughputPerDay,
    backlogDays: round(active / dailyCapacity, 1),
    loadPercent,
    tone,
    belowPlan,
    updatedAt: now.toISOString(),
  };
}