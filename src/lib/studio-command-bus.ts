/**
 * Wave 200 Milestone: Canonical Studio Domain Event Bus Registry.
 */
export type StudioEventType =
  | 'ORDER_CREATED'
  | 'PAYMENT_SETTLED'
  | 'PROOF_APPROVED'
  | 'BOTTLENECK_DETECTED'
  | 'STOCK_LOW'
  | 'WA_RECEIVED';

export type EventSeverity = 'INFO' | 'WARN' | 'CRITICAL';

export interface StudioEventMeta {
  type: StudioEventType;
  label: string;
  severity: EventSeverity;
  channels: Array<'wa_owner' | 'admin_inbox' | 'audit_log'>;
}

export const STUDIO_EVENT_REGISTRY: Record<StudioEventType, StudioEventMeta> = {
  ORDER_CREATED: { type: 'ORDER_CREATED', label: 'Pesanan Baru Masuk', severity: 'INFO', channels: ['admin_inbox', 'audit_log'] },
  PAYMENT_SETTLED: { type: 'PAYMENT_SETTLED', label: 'Pembayaran Lunas', severity: 'INFO', channels: ['wa_owner', 'admin_inbox', 'audit_log'] },
  PROOF_APPROVED: { type: 'PROOF_APPROVED', label: 'Desain Di-ACC Klien', severity: 'INFO', channels: ['admin_inbox', 'audit_log'] },
  BOTTLENECK_DETECTED: { type: 'BOTTLENECK_DETECTED', label: 'Bottleneck Produksi', severity: 'CRITICAL', channels: ['wa_owner', 'admin_inbox', 'audit_log'] },
  STOCK_LOW: { type: 'STOCK_LOW', label: 'Stok Bahan Menipis', severity: 'WARN', channels: ['wa_owner', 'admin_inbox'] },
  WA_RECEIVED: { type: 'WA_RECEIVED', label: 'Pesan WA Masuk', severity: 'INFO', channels: ['admin_inbox'] },
};

export function formatStudioEventSummary(type: StudioEventType, ref: string, detail: string): string {
  const meta = STUDIO_EVENT_REGISTRY[type];
  return `[${meta.severity}] ${meta.label} (${ref}) — ${detail.trim()}`;
}
