/**
 * Builder template resmi WhatsApp Business Cloud API (`rekomendasi-api-in-torma.md` §2.2).
 *
 * Prinsip:
 * - Menjamin parameter template memenuhi batas Meta (tanpa newline/tab/spasi beruntun > 4).
 * - Memisahkan layer builder template dari pengirim agar perpindahan dari GoWA
 *   ke Cloud API resmi tidak mengubah logika pesanan.
 */
import { normalizeWA } from '../../src/lib/format';

export type MetaTemplateName =
  | 'order_confirmation'
  | 'payment_received'
  | 'order_ready_pickup'
  | 'shipping_waybill';

export interface MetaTemplateSpec {
  name: MetaTemplateName;
  label: string;
  language: string;
  params: string[];
  previewText: string;
}

export const META_TEMPLATE_REGISTRY: Record<
  MetaTemplateName,
  { label: string; requiredParams: string[]; formatPreview: (p: string[]) => string }
> = {
  order_confirmation: {
    label: 'Konfirmasi Pesanan',
    requiredParams: ['customerName', 'orderCode', 'totalFormatted'],
    formatPreview: ([name, code, total]) =>
      `Halo ${name}, pesanan ${code} di in.torma sudah kami terima dengan total ${total}.`,
  },
  payment_received: {
    label: 'Pembayaran Diterima',
    requiredParams: ['customerName', 'orderCode', 'amountFormatted'],
    formatPreview: ([name, code, amt]) =>
      `Terima kasih ${name}! Pembayaran ${amt} untuk pesanan ${code} telah dikonfirmasi.`,
  },
  order_ready_pickup: {
    label: 'Pesanan Siap Diambil',
    requiredParams: ['customerName', 'orderCode'],
    formatPreview: ([name, code]) =>
      `Halo ${name}, pesanan ${code} sudah selesai QC dan siap diambil di studio in.torma.`,
  },
  shipping_waybill: {
    label: 'Update Nomor Resi',
    requiredParams: ['customerName', 'orderCode', 'courier', 'waybill'],
    formatPreview: ([name, code, courier, resi]) =>
      `Halo ${name}, pesanan ${code} sudah dikirim via ${courier} dengan nomor resi ${resi}.`,
  },
};

/** Bersihkan teks parameter agar lolos validasi ketat Meta Cloud API. */
export function sanitizeMetaTemplateParam(raw: unknown, maxLen = 120): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildMetaTemplatePayload(input: {
  to: string;
  template: MetaTemplateName;
  params: Record<string, unknown>;
  language?: string;
}):
  | { ok: true; payload: Record<string, unknown>; previewText: string }
  | { ok: false; error: string } {
  const to = normalizeWA(input.to);
  if (!to) {
    return { ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' };
  }
  const spec = META_TEMPLATE_REGISTRY[input.template];
  if (!spec) {
    return { ok: false, error: 'Nama template WhatsApp tidak dikenali.' };
  }
  const values: string[] = [];
  for (const key of spec.requiredParams) {
    const val = sanitizeMetaTemplateParam(input.params[key]);
    if (!val) {
      return { ok: false, error: `Parameter template '${key}' wajib diisi.` };
    }
    values.push(val);
  }
  const language = String(input.language || 'id').trim() || 'id';
  return {
    ok: true,
    previewText: spec.formatPreview(values),
    payload: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: input.template,
        language: { code: language },
        components: [
          {
            type: 'body',
            parameters: values.map((text) => ({ type: 'text', text })),
          },
        ],
      },
    },
  };
}
