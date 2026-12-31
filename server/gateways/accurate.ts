/**
 * Adapter & mapper faktur Accurate Online (`rekomendasi-api-in-torma.md` §3).
 *
 * Aturan arsitektur:
 * - `in.torma` tetap menjadi satu sumber kebenaran transaksi (tanpa dual-master).
 * - Hanya menyusun payload sinkronisasi faktur penjualan yang valid & jujur `503 unconfigured`
 *   sampai `ACCURATE_API_TOKEN` dan `ACCURATE_HOST` dikonfigurasi.
 */
export interface AccurateInvoiceInput {
  orderCode: string;
  customerName: string;
  customerPhone?: string;
  transDateIso: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  notes?: string;
}

export interface AccurateInvoicePayload {
  number: string;
  customerNo: string;
  customerName: string;
  transDate: string; // DD/MM/YYYY sesuai format Accurate Online
  description: string;
  detailItem: Array<{
    itemNo: string;
    detailName: string;
    quantity: number;
    unitPrice: number;
    itemCashDiscount: number;
  }>;
  sourceOfTruth: 'intorma';
}

export function isAccurateConfigured(): boolean {
  return Boolean(
    (process.env.ACCURATE_API_TOKEN ?? '').trim() &&
      (process.env.ACCURATE_HOST ?? '').trim(),
  );
}

export function formatAccurateDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function buildAccurateInvoicePayload(
  input: AccurateInvoiceInput,
): { ok: true; payload: AccurateInvoicePayload } | { ok: false; error: string } {
  const orderCode = String(input.orderCode ?? '').trim().slice(0, 40);
  const customerName = String(input.customerName ?? '').trim().slice(0, 120);
  const itemName = String(input.itemName ?? '').trim().slice(0, 160);
  const transDate = formatAccurateDate(input.transDateIso);
  const qty = Number(input.quantity);
  const unitPrice = Number(input.unitPrice);
  const discount = Math.max(0, Math.round(Number(input.discountAmount ?? 0) || 0));

  if (!orderCode || !customerName || !itemName) {
    return { ok: false, error: 'Kode pesanan, nama pelanggan, dan item wajib diisi.' };
  }
  if (!transDate) {
    return { ok: false, error: 'Tanggal transaksi tidak valid.' };
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Jumlah item harus lebih dari 0.' };
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    return { ok: false, error: 'Harga satuan tidak valid.' };
  }
  const phoneDigits = String(input.customerPhone ?? '').replace(/\D+/g, '');
  const customerNo = phoneDigits ? `CUST-${phoneDigits.slice(-8)}` : `CUST-${orderCode.slice(-6)}`;

  return {
    ok: true,
    payload: {
      number: orderCode,
      customerNo,
      customerName,
      transDate,
      description: String(input.notes ?? `Pesanan ${orderCode} dari in.torma`).trim().slice(0, 200),
      detailItem: [
        {
          itemNo: 'CETAK-CUSTOM',
          detailName: itemName,
          quantity: qty,
          unitPrice: Math.round(unitPrice),
          itemCashDiscount: discount,
        },
      ],
      sourceOfTruth: 'intorma',
    },
  };
}
