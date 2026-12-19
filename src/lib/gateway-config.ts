import { normalizeWA, rupiah, tanggalJam } from './format';
import { STATUS_META } from './status';
import type { OrderStatus } from './types';

export type WAProvider = 'fonnte' | 'cloud' | 'openwa' | 'gowa';
export type MidtransEnvironment = 'production' | 'sandbox';
export type MidtransKeyEnvironment = MidtransEnvironment | 'unknown' | 'missing';
export type GatewayPaymentMethod = 'qris' | 'bca_va' | 'bni_va' | 'bri_va' | 'permata_va';

export interface MidtransConfigState {
  enabled: boolean;
  environment: MidtransEnvironment;
  keyEnvironment: MidtransKeyEnvironment;
  mismatch: boolean;
}

export interface GatewayPaymentMethodMeta {
  id: GatewayPaymentMethod;
  label: string;
  hint: string;
  kind: 'qris' | 'va';
  bank?: string;
}

export const GATEWAY_PAYMENT_METHODS: GatewayPaymentMethodMeta[] = [
  {
    id: 'qris',
    label: 'QRIS Otomatis',
    hint: 'Scan GoPay, OVO, DANA, ShopeePay, BCA Mobile, atau m-banking apa saja.',
    kind: 'qris',
  },
  {
    id: 'bca_va',
    label: 'BCA Virtual Account',
    hint: 'Transfer otomatis via m-BCA, KlikBCA, atau ATM BCA.',
    kind: 'va',
    bank: 'BCA',
  },
  {
    id: 'bni_va',
    label: 'BNI Virtual Account',
    hint: 'Transfer otomatis via BNI Mobile Banking atau ATM.',
    kind: 'va',
    bank: 'BNI',
  },
  {
    id: 'bri_va',
    label: 'BRI Virtual Account',
    hint: 'Transfer otomatis via BRImo atau ATM BRI.',
    kind: 'va',
    bank: 'BRI',
  },
  {
    id: 'permata_va',
    label: 'Permata Virtual Account',
    hint: 'Transfer otomatis via PermataMobile atau jaringan ATM Bersama.',
    kind: 'va',
    bank: 'Permata',
  },
];

const CANONICAL_SITE_URL = 'https://in-torma.vercel.app';
const LEGACY_SITE_URL = 'https://intorma-psi.vercel.app';
const RESERVED_SITE_URL = 'https://in.torma.vercel.app';

export function resolveSiteUrl(env: {
  nextPublicSiteUrl?: string;
  viteSiteUrl?: string;
  appUrl?: string;
  vercelProductionUrl?: string;
  vercelUrl?: string;
} = {}): string {
  const candidates = [env.nextPublicSiteUrl, env.viteSiteUrl, env.appUrl]
    .map((v) => v?.trim().replace(/\/+$/, ''))
    .filter((v): v is string => Boolean(v));

  for (const val of candidates) {
    if (val && val !== LEGACY_SITE_URL && val !== RESERVED_SITE_URL) {
      return val;
    }
  }

  const vercelHost = env.vercelProductionUrl?.trim() || env.vercelUrl?.trim();
  if (vercelHost) {
    const cleanHost = vercelHost.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (cleanHost && `https://${cleanHost}` !== RESERVED_SITE_URL) {
      return `https://${cleanHost}`;
    }
  }

  return CANONICAL_SITE_URL;
}

export function trustedUploadOrigin(
  originHeader: string | null | undefined,
  siteUrl: string,
  isProduction: boolean,
): string {
  const fallback = new URL(siteUrl).origin;
  if (!originHeader) return fallback;
  try {
    const given = new URL(originHeader).origin;
    const allowed = new Set([fallback, new URL(CANONICAL_SITE_URL).origin, new URL(LEGACY_SITE_URL).origin]);
    if (!isProduction || given.startsWith('http://localhost:') || given.startsWith('http://127.0.0.1:')) {
      allowed.add(given);
    }
    return allowed.has(given) ? given : fallback;
  } catch {
    return fallback;
  }
}

export function resolveWaProvider(env: {
  waProvider?: string;
  fonnteToken?: string;
  metaToken?: string;
  metaPhoneId?: string;
  openwaBaseUrl?: string;
  openwaApiKey?: string;
  gowaBaseUrl?: string;
  gowaUsername?: string;
  gowaPassword?: string;
}): WAProvider {
  const configured = (env.waProvider || '').trim().toLowerCase();
  if (configured === 'cloud' || configured === 'fonnte' || configured === 'openwa' || configured === 'gowa') {
    return configured;
  }
  if (env.fonnteToken?.trim()) return 'fonnte';
  if (env.openwaBaseUrl?.trim() && env.openwaApiKey?.trim()) return 'openwa';
  if (env.gowaBaseUrl?.trim() && env.gowaUsername?.trim() && env.gowaPassword?.trim()) return 'gowa';
  if (env.metaToken?.trim() && env.metaPhoneId?.trim()) return 'cloud';
  return 'fonnte';
}

export function isWaConfigured(env: {
  waProvider?: string;
  fonnteToken?: string;
  metaToken?: string;
  metaPhoneId?: string;
  openwaBaseUrl?: string;
  openwaApiKey?: string;
  gowaBaseUrl?: string;
  gowaUsername?: string;
  gowaPassword?: string;
}): boolean {
  const provider = resolveWaProvider(env);
  if (provider === 'fonnte') return Boolean(env.fonnteToken?.trim());
  if (provider === 'cloud') return Boolean(env.metaToken?.trim() && env.metaPhoneId?.trim());
  if (provider === 'gowa') return Boolean(env.gowaBaseUrl?.trim() && env.gowaUsername?.trim() && env.gowaPassword?.trim());
  return Boolean(env.openwaBaseUrl?.trim() && env.openwaApiKey?.trim());
}

export function midtransConfiguration(
  serverKey?: string,
  productionFlag?: string,
): MidtransConfigState {
  const key = (serverKey || '').trim();
  const flag = (productionFlag || '').trim();
  const keyEnvironment: MidtransKeyEnvironment = !key
    ? 'missing'
    : key.startsWith('SB-Mid-server-')
      ? 'sandbox'
      : key.startsWith('Mid-server-')
        ? 'production'
        : 'unknown';

  const environment: MidtransEnvironment =
    flag === '1' || flag.toLowerCase() === 'true'
      ? 'production'
      : flag === '0' || flag.toLowerCase() === 'false'
        ? 'sandbox'
        : keyEnvironment === 'production'
          ? 'production'
          : 'sandbox';

  return {
    enabled: Boolean(key),
    environment,
    keyEnvironment,
    mismatch:
      (keyEnvironment === 'production' && environment !== 'production') ||
      (keyEnvironment === 'sandbox' && environment !== 'sandbox'),
  };
}

export function orderCodeFromMidtransId(orderIdUsed: string): string {
  return orderIdUsed.replace(/-P[A-Z0-9-]+$/i, '').toUpperCase();
}

/** Cocokkan notifikasi/status dengan invoice aktif sebelum menandai pesanan lunas. */
export function matchesMidtransInvoice(input: {
  receivedOrderId: string;
  expectedOrderId: string;
  notificationAmount: string | number;
  transactionAmount: string | number;
  invoiceAmount: number;
  orderAmount: number | null;
}): boolean {
  const notificationAmount = Number(input.notificationAmount);
  const transactionAmount = Number(input.transactionAmount);
  const invoiceAmount = Number(input.invoiceAmount);
  const orderAmount = Number(input.orderAmount);
  return Boolean(
    input.receivedOrderId && input.receivedOrderId === input.expectedOrderId &&
    Number.isFinite(notificationAmount) && Number.isFinite(transactionAmount) &&
    Number.isFinite(invoiceAmount) && Number.isFinite(orderAmount) &&
    Math.round(notificationAmount) === Math.round(invoiceAmount) &&
    Math.round(transactionAmount) === Math.round(invoiceAmount) &&
    Math.round(invoiceAmount) === Math.round(orderAmount),
  );
}

export function resolveStudioWaNumber(configured?: string): string {
  return normalizeWA(configured?.trim() || '6289617607952') || '6289617607952';
}

export function formatStudioWhatsAppOrderCreated(input: {
  code: string;
  name: string;
  service: string;
  total: number | null;
  deadlineAt: string | null;
  trackUrl: string;
}): string {
  const totalText = input.total != null ? rupiah(input.total) : 'Menunggu konfirmasi admin';
  const deadlineText = input.deadlineAt ? tanggalJam(input.deadlineAt) : 'Sesuai estimasi studio';
  return [
    `Halo ${input.name}, pesananmu ${input.code} sudah kami terima.`,
    `${input.service}`,
    `Total: ${totalText}`,
    `Target selesai: ${deadlineText}`,
    `Pantau & bayar: ${input.trackUrl}`,
  ].join('\n');
}

export function formatStudioWhatsAppStatusUpdate(input: {
  code: string;
  name: string;
  status: OrderStatus;
  price: number | null;
  paid: boolean;
  note?: string;
  trackUrl: string;
}): string {
  const label = STATUS_META[input.status]?.label ?? input.status;
  const parts: string[] = [
    `Halo ${input.name}, update pesanan ${input.code}: ${label}.`,
    input.price != null ? `Total: ${rupiah(input.price)}` : '',
    input.paid ? 'Pembayaran: Lunas.' : input.price != null ? 'Pembayaran: Menunggu pelunasan.' : '',
    input.note ? `Catatan studio: ${input.note}` : '',
    `Pantau di: ${input.trackUrl}`,
  ];
  return parts.filter(Boolean).join('\n');
}
