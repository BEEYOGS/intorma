import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { getEnv } from '../env';
import {
  GATEWAY_PAYMENT_METHODS,
  type GatewayPaymentMethod,
} from '../../src/lib/gateway-config';
import { normalizeWA } from '../../src/lib/format';
import { diagnoseMidtransError } from '../../src/lib/midtrans-diag';

export interface MidtransChargeOutput {
  method: GatewayPaymentMethod;
  transactionId: string;
  orderIdUsed: string;
  status: string;
  expiresAt: string;
  qrString?: string;
  qrDataUrl?: string;
  vaNumber?: string;
  bank?: string;
  snapToken?: string;
  redirectUrl?: string;
  viaSnap?: boolean;
}

export class MidtransApiError extends Error {
  readonly statusCode: string;
  readonly channelNotActivated: boolean;
  constructor(message: string, statusCode = '', channelNotActivated = false) {
    super(message);
    this.name = 'MidtransApiError';
    this.statusCode = statusCode;
    this.channelNotActivated = channelNotActivated;
  }
}

export interface MidtransStatusOutput {
  transactionStatus: string;
  fraudStatus?: string;
  grossAmount: string;
  transactionId?: string;
  paymentType?: string;
}

const EXPIRY_MINUTES = 60;

/** Parse waktu kedaluwarsa Midtrans ("yyyy-MM-dd HH:mm:ss" WIB) dengan aman. */
export function parseMidtransExpiry(raw: string | undefined, nowMs = Date.now()): string {
  if (raw) {
    const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
    // Midtrans mengembalikan waktu WIB tanpa zona; asumsikan +07:00 bila zona tidak ada.
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
    const parsed = Date.parse(hasZone ? normalized : `${normalized}+07:00`);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return new Date(nowMs + EXPIRY_MINUTES * 60_000).toISOString();
}

function midtransBaseUrl(): string {
  const env = getEnv();
  return env.midtrans.environment === 'production'
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
}

function midtransSnapUrl(): string {
  const env = getEnv();
  return env.midtrans.environment === 'production'
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
}

export function isSafeMidtransRedirectUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'app.midtrans.com' || parsed.hostname === 'app.sandbox.midtrans.com')
    );
  } catch {
    return false;
  }
}

function isChannelNotActivatedError(statusCode: string | undefined, message: string | undefined): boolean {
  const code = String(statusCode ?? '').trim();
  const msg = String(message ?? '').toLowerCase();
  return (
    code === '402' ||
    msg.includes('payment channel is not activated') ||
    msg.includes("merchant doesn't have access for this payment type") ||
    msg.includes('merchant does not have access for this payment type')
  );
}

async function createMidtransSnapFallback(
  order: { code: string; price: number; name: string; wa: string },
  method: GatewayPaymentMethod,
  attempt: number,
  fallbackOrderId: string,
): Promise<MidtransChargeOutput | null> {
  const safeName = (order.name || 'Pelanggan').trim().slice(0, 50) || 'Pelanggan';
  const safePhone = normalizeWA(order.wa || '');
  // Snap memakai order_id berbeda agar tidak bentrok dengan permintaan Core API yang ditolak.
  const snapOrderId = makeUniqueMidtransOrderId(order.code, method, order.price, attempt + 1);
  const res = await fetch(midtransSnapUrl(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      authorization: midtransAuthHeader(),
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: snapOrderId,
        gross_amount: Math.round(order.price),
      },
      enabled_payments:
        method === 'qris'
          ? ['other_qris', 'gopay']
          : [method],
      customer_details: {
        first_name: safeName,
        ...(safePhone ? { phone: safePhone } : {}),
      },
      expiry: {
        duration: EXPIRY_MINUTES,
        unit: 'minute',
      },
    }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);

  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as {
    token?: string;
    redirect_url?: string;
  } | null;
  if (!data?.token || !isSafeMidtransRedirectUrl(data.redirect_url)) return null;
  return {
    method,
    transactionId: data.token,
    orderIdUsed: snapOrderId || fallbackOrderId,
    status: 'pending',
    expiresAt: new Date(Date.now() + EXPIRY_MINUTES * 60_000).toISOString(),
    snapToken: data.token,
    redirectUrl: data.redirect_url,
    viaSnap: true,
  };
}

function midtransAuthHeader(): string {
  const env = getEnv();
  return `Basic ${Buffer.from(`${env.midtransServerKey}:`).toString('base64')}`;
}

export function makeUniqueMidtransOrderId(
  code: string,
  method: GatewayPaymentMethod,
  price: number,
  attempt = 1,
): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${code}|${method}|${Math.round(price)}|${attempt}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `${code}-P${digest}`;
}

export async function qrDataUrlFromString(qrString: string): Promise<string> {
  return QRCode.toDataURL(qrString, {
    margin: 1,
    width: 512,
    errorCorrectionLevel: 'M',
    color: { dark: '#09090b', light: '#ffffff' },
  });
}

async function fetchQrActionDataUrl(
  actions: Array<{ name: string; url: string }> | undefined,
): Promise<string | undefined> {
  const action =
    actions?.find((item) => item.name === 'generate-qr-code-v2') ??
    actions?.find((item) => item.name === 'generate-qr-code');
  if (!action?.url) return undefined;
  const qrRes = await fetch(action.url, {
    headers: { authorization: midtransAuthHeader() },
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!qrRes?.ok) return undefined;
  const buf = Buffer.from(await qrRes.arrayBuffer());
  const contentType = qrRes.headers.get('content-type') ?? 'image/png';
  return `data:${contentType};base64,${buf.toString('base64')}`;
}

async function tryCoreApiGopayQr(
  order: { code: string; price: number; name: string; wa: string },
  attempt: number,
): Promise<MidtransChargeOutput | null> {
  const gopayOrderId = makeUniqueMidtransOrderId(order.code, 'qris', order.price, attempt + 100);
  const safeName = (order.name || 'Pelanggan').trim().slice(0, 50) || 'Pelanggan';
  const safePhone = normalizeWA(order.wa || '');
  const res = await fetch(`${midtransBaseUrl()}/v2/charge`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      authorization: midtransAuthHeader(),
      'Idempotency-Key': gopayOrderId,
    },
    body: JSON.stringify({
      payment_type: 'gopay',
      transaction_details: {
        order_id: gopayOrderId,
        gross_amount: Math.round(order.price),
      },
      customer_details: {
        first_name: safeName,
        ...(safePhone ? { phone: safePhone } : {}),
      },
      custom_expiry: {
        expiry_duration: EXPIRY_MINUTES,
        unit: 'minute',
      },
    }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);

  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as {
    transaction_id?: string;
    order_id?: string;
    transaction_status?: string;
    expiry_time?: string;
    qr_string?: string;
    actions?: Array<{ name: string; url: string }>;
  } | null;
  if (!data?.transaction_id || !data.transaction_status) return null;
  const qrString = data.qr_string;
  const qrDataUrl = qrString
    ? await qrDataUrlFromString(qrString)
    : await fetchQrActionDataUrl(data.actions);
  if (!qrDataUrl) return null;
  return {
    method: 'qris',
    transactionId: data.transaction_id,
    orderIdUsed: data.order_id ?? gopayOrderId,
    status: data.transaction_status,
    expiresAt: parseMidtransExpiry(data.expiry_time),
    qrString,
    qrDataUrl,
    viaSnap: false,
  };
}

export async function createMidtransCharge(
  order: { code: string; price: number; name: string; wa: string },
  method: GatewayPaymentMethod,
  attempt = 1,
): Promise<MidtransChargeOutput> {
  const env = getEnv();
  if (!env.midtrans.enabled) {
    throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi.');
  }
  if (env.midtrans.mismatch) {
    throw new Error(
      `Konfigurasi Midtrans tidak cocok (${env.midtrans.keyEnvironment} vs ${env.midtrans.environment}).`,
    );
  }
  const meta = GATEWAY_PAYMENT_METHODS.find((m) => m.id === method);
  if (!meta) {
    throw new Error('Metode pembayaran gateway tidak dikenal.');
  }

  const orderIdUsed = makeUniqueMidtransOrderId(order.code, method, order.price, attempt);
  const safeName = (order.name || 'Pelanggan').trim().slice(0, 50) || 'Pelanggan';
  const safePhone = normalizeWA(order.wa || '');
  const body: Record<string, unknown> = {
    payment_type: meta.kind === 'qris' ? 'qris' : 'bank_transfer',
    transaction_details: {
      order_id: orderIdUsed,
      gross_amount: Math.round(order.price),
    },
    customer_details: {
      first_name: safeName,
      ...(safePhone ? { phone: safePhone } : {}),
    },
    custom_expiry: {
      expiry_duration: EXPIRY_MINUTES,
      unit: 'minute',
    },
  };

  if (meta.kind === 'qris') {
    const acquirer = (process.env.MIDTRANS_QRIS_ACQUIRER || 'gopay').trim() || 'gopay';
    body.qris = { acquirer };
  } else {
    body.bank_transfer = { bank: method.replace('_va', '') };
  }

  const response = await fetch(`${midtransBaseUrl()}/v2/charge`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      authorization: midtransAuthHeader(),
      'Idempotency-Key': orderIdUsed,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

  const data = (await response.json().catch(() => null)) as {
    transaction_id?: string;
    order_id?: string;
    transaction_status?: string;
    expiry_time?: string;
    qr_string?: string;
    actions?: Array<{ name: string; url: string }>;
    va_numbers?: Array<{ bank: string; va_number: string }>;
    permata_va_number?: string;
    status_message?: string;
    status_code?: string;
  } | null;

  if (!response.ok || !data?.transaction_id || !data.transaction_status) {
    const detail = data?.status_message || data?.status_code || `HTTP ${response.status}`;
    const notActivated = isChannelNotActivatedError(data?.status_code, detail);
    if (notActivated) {
      // Bila kanal `qris` Core API mengembalikan 402, coba `payment_type: 'gopay'`
      // dulu agar pelanggan tetap mendapat UI QRIS 100% custom in-app tanpa iframe Snap.
      if (method === 'qris') {
        const gopayQr = await tryCoreApiGopayQr(order, attempt);
        if (gopayQr) return gopayQr;
      }
      // Fallback terakhir ke halaman resmi Midtrans Snap agar pelanggan tetap bisa bayar.
      const snap = await createMidtransSnapFallback(order, method, attempt, orderIdUsed);
      if (snap) return snap;
    }
    const hint = diagnoseMidtransError(data?.status_code, detail);
    throw new MidtransApiError(
      `Midtrans menolak permintaan: ${detail}${hint ? ` (${hint})` : ''}`,
      String(data?.status_code ?? response.status),
      notActivated,
    );
  }

  const qrString = data.qr_string;
  let qrDataUrl = qrString ? await qrDataUrlFromString(qrString) : undefined;

  if (!qrDataUrl && method === 'qris') {
    qrDataUrl = await fetchQrActionDataUrl(data.actions);
  }

  const va = data.va_numbers?.[0];
  const expiresAt = parseMidtransExpiry(data.expiry_time);

  return {
    method,
    transactionId: data.transaction_id,
    orderIdUsed: data.order_id ?? orderIdUsed,
    status: data.transaction_status,
    expiresAt,
    qrString,
    qrDataUrl,
    vaNumber: va?.va_number ?? data.permata_va_number,
    bank: meta.bank ?? va?.bank?.toUpperCase(),
  };
}

export async function getMidtransStatus(orderIdUsed: string): Promise<MidtransStatusOutput | null> {
  const env = getEnv();
  if (!env.midtrans.enabled) return null;
  const response = await fetch(
    `${midtransBaseUrl()}/v2/${encodeURIComponent(orderIdUsed)}/status`,
    {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: midtransAuthHeader(),
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) return null;
  const data = (await response.json().catch(() => null)) as {
    transaction_status?: string;
    fraud_status?: string;
    gross_amount?: string;
    transaction_id?: string;
    payment_type?: string;
  } | null;
  if (!data?.transaction_status || !data.gross_amount) return null;
  return {
    transactionStatus: data.transaction_status,
    fraudStatus: data.fraud_status,
    grossAmount: data.gross_amount,
    transactionId: data.transaction_id,
    paymentType: data.payment_type,
  };
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  given: string,
): boolean {
  if (!/^[0-9a-f]{128}$/i.test(given)) return false;
  const env = getEnv();
  const actual = Buffer.from(given, 'hex');
  const keys = [env.midtransSignatureKey, env.midtransServerKey].filter(Boolean);
  return keys.some((key) => {
    const expectedHex = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${key}`)
      .digest('hex');
    const expected = Buffer.from(expectedHex, 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  });
}

export function isMidtransSettled(status: string, fraudStatus?: string): boolean {
  if (status === 'settlement') return true;
  if (status === 'capture') return !fraudStatus || fraudStatus === 'accept';
  return false;
}

export function isMidtransFailed(status: string): boolean {
  return status === 'deny' || status === 'cancel' || status === 'expire' || status === 'failure';
}
