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
    color: 'var(--v2-warning-fg)',
    printColor: '#96590a',
    bgClass: 'bg-[var(--v2-warning-bg)]',
    textClass: 'text-[var(--v2-warning-fg)]',
    borderClass: 'border-[var(--v2-warning-border)]',
    icon: 'clock',
    wa: (c, n) =>
      `Halo ${n}, pesananmu ${c} sudah kami terima. Kami cek brief-nya dulu, lalu kabari soal jadwal produksi.`,
  },
  dikerjakan: {
    label: 'Sedang dikerjakan',
    short: 'Dikerjakan',
    color: 'var(--v2-text-accent)',
    printColor: '#0a0a0a',
    bgClass: 'bg-[var(--v2-info-bg)]',
    textClass: 'text-[var(--v2-info-fg)]',
    borderClass: 'border-[var(--v2-info-border)]',
    icon: 'hammer',
    wa: (c, n) => `Halo ${n}, pesanan ${c} sekarang sedang dikerjakan oleh tim studio.`,
  },
  revisi: {
    label: 'Revisi',
    short: 'Revisi',
    color: 'var(--v2-text-accent)',
    printColor: '#0a0a0a',
    bgClass: 'bg-[var(--v2-bg-layer-02)]',
    textClass: 'text-[var(--v2-text-base)]',
    borderClass: 'border-[var(--v2-border-strong)]',
    icon: 'rotate',
    wa: (c, n) => `Halo ${n}, pesanan ${c} masuk tahap revisi. Kami lanjutkan sesuai catatanmu.`,
  },
  selesai: {
    label: 'Selesai',
    short: 'Selesai',
    color: 'var(--v2-success-fg)',
    printColor: '#08754a',
    bgClass: 'bg-[var(--v2-success-bg)]',
    textClass: 'text-[var(--v2-success-fg)]',
    borderClass: 'border-[var(--v2-success-border)]',
    icon: 'check',
    wa: (c, n) => `Halo ${n}, pesanan ${c} sudah selesai. File final atau jadwal pengambilan siap dikirim.`,
  },
  batal: {
    label: 'Dibatalkan',
    short: 'Batal',
    color: 'var(--v2-danger-fg)',
    printColor: '#a71f16',
    bgClass: 'bg-[var(--v2-danger-bg)]',
    textClass: 'text-[var(--v2-danger-fg)]',
    borderClass: 'border-[var(--v2-danger-border)]',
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
