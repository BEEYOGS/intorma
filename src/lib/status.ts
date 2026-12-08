import type { OrderStatus } from './types';

export const STATUSES: readonly OrderStatus[] = [
  'menunggu',
  'dikerjakan',
  'revisi',
  'selesai',
  'batal',
] as const;

export type StatusIconName = 'clock' | 'hammer' | 'rotate' | 'check' | 'ban';

export const STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    short: string;
    color: string;
    printColor: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
    icon: StatusIconName;
    wa: (code: string, name: string) => string;
  }
> = {
  menunggu: {
    label: 'Menunggu konfirmasi',
    short: 'Menunggu',
    color: '#f59e0b',
    printColor: '#92400e',
    bgClass: 'bg-amber-500/10',
    textClass: 'text-amber-600 dark:text-amber-400',
    borderClass: 'border-amber-500/30',
    icon: 'clock',
    wa: (c, n) =>
      `Halo ${n}, pesananmu ${c} sudah kami terima. Kami cek brief-nya dulu, lalu kabari soal jadwal produksi.`,
  },
  dikerjakan: {
    label: 'Sedang dikerjakan',
    short: 'Dikerjakan',
    color: 'var(--accent)',
    printColor: '#0a0a0a',
    bgClass: 'bg-[var(--accent)]/10',
    textClass: 'text-[var(--accent)] dark:text-[var(--accent)]',
    borderClass: 'border-[var(--accent)]/30',
    icon: 'hammer',
    wa: (c, n) => `Halo ${n}, pesanan ${c} sekarang sedang dikerjakan oleh tim studio.`,
  },
  revisi: {
    label: 'Revisi',
    short: 'Revisi',
    color: 'var(--accent)',
    printColor: '#0a0a0a',
    bgClass: 'bg-[var(--accent)]/10',
    textClass: 'text-[var(--accent)] dark:text-[var(--accent)]',
    borderClass: 'border-[var(--accent)]/30',
    icon: 'rotate',
    wa: (c, n) => `Halo ${n}, pesanan ${c} masuk tahap revisi. Kami lanjutkan sesuai catatanmu.`,
  },
  selesai: {
    label: 'Selesai',
    short: 'Selesai',
    color: '#22c55e',
    printColor: '#15803d',
    bgClass: 'bg-emerald-500/10',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    borderClass: 'border-emerald-500/30',
    icon: 'check',
    wa: (c, n) => `Halo ${n}, pesanan ${c} sudah selesai. File final atau jadwal pengambilan siap dikirim.`,
  },
  batal: {
    label: 'Dibatalkan',
    short: 'Batal',
    color: '#ef4444',
    printColor: '#b91c1c',
    bgClass: 'bg-red-500/10',
    textClass: 'text-red-600 dark:text-red-400',
    borderClass: 'border-red-500/30',
    icon: 'ban',
    wa: (c, n) => `Halo ${n}, pesanan ${c} dibatalkan. Kalau ini keliru, balas chat ini.`,
  },
};

export function isStatus(value: string): value is OrderStatus {
  return (STATUSES as readonly string[]).includes(value);
}

export function asStatus(value: string): OrderStatus {
  return isStatus(value) ? value : 'menunggu';
}

export const NEXT_STATUS: Record<OrderStatus, readonly OrderStatus[]> = {
  menunggu: ['dikerjakan', 'batal'],
  dikerjakan: ['selesai', 'revisi', 'batal'],
  revisi: ['dikerjakan', 'selesai', 'batal'],
  selesai: ['dikerjakan'],
  batal: ['menunggu'],
};

export function canTransition(from: string, to: string): boolean {
  if (!isStatus(from) || !isStatus(to)) return false;
  return from === to || NEXT_STATUS[from].includes(to);
}

export function allowedStatuses(current: string): readonly OrderStatus[] {
  if (!isStatus(current)) return STATUSES;
  return [current, ...NEXT_STATUS[current].filter((s) => s !== current)];
}
