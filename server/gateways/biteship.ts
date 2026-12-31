/**
 * Adapter Biteship API (`rekomendasi-api-in-torma.md` §2.1).
 *
 * Prinsip jujur:
 * - Tidak pernah mengembalikan tarif/resi palsu bila `BITESHIP_API_KEY` belum diisi.
 * - Menggunakan perhitungan berat tagih (volumetrik) dari modul Blood Lang WASM.
 */
import { bloodChargeableWeightGrams } from '../lib/blood-wasm';

const BITESHIP_BASE = 'https://api.biteship.com/v1';

export interface ShippingRateQuote {
  company: string;
  courierName: string;
  courierCode: string;
  serviceName: string;
  serviceCode: string;
  description: string;
  duration: string;
  price: number;
  type: string;
}

export interface ShippingRatesResult {
  ok: boolean;
  unconfigured?: boolean;
  chargeableWeightGrams: number;
  weightEngine: 'blood-wasm' | 'ts-fallback';
  pricing: ShippingRateQuote[];
  error?: string;
}

export interface ShippingTrackingEvent {
  note: string;
  status: string;
  updatedAt: string;
}

export interface ShippingTrackingResult {
  ok: boolean;
  unconfigured?: boolean;
  waybillId?: string;
  courierCode?: string;
  status?: string;
  history: ShippingTrackingEvent[];
  error?: string;
}

export function getBiteshipApiKey(): string {
  return (process.env.BITESHIP_API_KEY ?? '').trim();
}

export function isBiteshipConfigured(): boolean {
  return Boolean(getBiteshipApiKey());
}

export function getBiteshipOriginPostalCode(): string {
  return (process.env.BITESHIP_ORIGIN_POSTAL_CODE ?? '').replace(/\D+/g, '').slice(0, 5);
}

export async function lookupBiteshipRates(input: {
  originPostalCode?: string;
  destinationPostalCode: string;
  actualWeightGrams: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  couriers?: string;
  itemName?: string;
  itemValue?: number;
}): Promise<ShippingRatesResult> {
  const weight = await bloodChargeableWeightGrams(
    input.actualWeightGrams,
    input.lengthCm ?? 0,
    input.widthCm ?? 0,
    input.heightCm ?? 0,
  );
  const apiKey = getBiteshipApiKey();
  if (!apiKey) {
    return {
      ok: false,
      unconfigured: true,
      chargeableWeightGrams: weight.grams,
      weightEngine: weight.engine,
      pricing: [],
      error: 'BITESHIP_API_KEY belum dikonfigurasi di server.',
    };
  }
  const originPostal = (input.originPostalCode || getBiteshipOriginPostalCode()).replace(/\D+/g, '');
  const destPostal = input.destinationPostalCode.replace(/\D+/g, '');
  if (originPostal.length !== 5 || destPostal.length !== 5) {
    return {
      ok: false,
      chargeableWeightGrams: weight.grams,
      weightEngine: weight.engine,
      pricing: [],
      error: 'Kode pos asal dan tujuan harus 5 digit angka.',
    };
  }
  const couriers = (input.couriers || 'jne,jnt,sicepat,anteraja,pos')
    .toLowerCase()
    .replace(/[^a-z0-9,_-]/g, '');

  try {
    const response = await fetch(`${BITESHIP_BASE}/rates/couriers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        origin_postal_code: Number(originPostal),
        destination_postal_code: Number(destPostal),
        couriers,
        items: [
          {
            name: (input.itemName || 'Paket Cetak in.torma').slice(0, 80),
            value: Math.max(1000, Math.round(input.itemValue ?? 50_000)),
            weight: Math.max(1, weight.grams),
            quantity: 1,
          },
        ],
      }),
      signal: AbortSignal.timeout(7000),
    });
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
      pricing?: Array<Record<string, unknown>>;
    } | null;
    if (!response.ok || !payload?.success) {
      return {
        ok: false,
        chargeableWeightGrams: weight.grams,
        weightEngine: weight.engine,
        pricing: [],
        error: payload?.error || `Biteship mengembalikan HTTP ${response.status}.`,
      };
    }
    const pricing: ShippingRateQuote[] = (payload.pricing ?? [])
      .map((item) => ({
        company: String(item.company ?? ''),
        courierName: String(item.courier_name ?? ''),
        courierCode: String(item.courier_code ?? ''),
        serviceName: String(item.courier_service_name ?? ''),
        serviceCode: String(item.courier_service_code ?? ''),
        description: String(item.description ?? ''),
        duration: String(item.duration ?? ''),
        price: Number(item.price ?? 0) || 0,
        type: String(item.type ?? ''),
      }))
      .sort((a, b) => a.price - b.price);
    return {
      ok: true,
      chargeableWeightGrams: weight.grams,
      weightEngine: weight.engine,
      pricing,
    };
  } catch (error) {
    return {
      ok: false,
      chargeableWeightGrams: weight.grams,
      weightEngine: weight.engine,
      pricing: [],
      error: error instanceof Error ? error.message : 'Gagal menghubungi Biteship.',
    };
  }
}

export async function trackBiteshipWaybill(
  courierCode: string,
  waybillId: string,
): Promise<ShippingTrackingResult> {
  const apiKey = getBiteshipApiKey();
  if (!apiKey) {
    return {
      ok: false,
      unconfigured: true,
      history: [],
      error: 'BITESHIP_API_KEY belum dikonfigurasi di server.',
    };
  }
  const courier = courierCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const waybill = waybillId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!courier || !waybill) {
    return {
      ok: false,
      history: [],
      error: 'Kode kurir dan nomor resi wajib diisi.',
    };
  }
  try {
    const response = await fetch(
      `${BITESHIP_BASE}/trackings/${encodeURIComponent(waybill)}/couriers/${encodeURIComponent(courier)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(7000),
      },
    );
    const payload = (await response.json().catch(() => null)) as {
      success?: boolean;
      error?: string;
      status?: string;
      history?: Array<{ note?: unknown; status?: unknown; updated_at?: unknown }>;
    } | null;
    if (!response.ok || !payload?.success) {
      return {
        ok: false,
        history: [],
        error: payload?.error || `Tracking Biteship gagal (HTTP ${response.status}).`,
      };
    }
    return {
      ok: true,
      waybillId: waybill,
      courierCode: courier,
      status: String(payload.status ?? ''),
      history: (payload.history ?? []).map((h) => ({
        note: String(h.note ?? ''),
        status: String(h.status ?? ''),
        updatedAt: String(h.updated_at ?? ''),
      })),
    };
  } catch (error) {
    return {
      ok: false,
      history: [],
      error: error instanceof Error ? error.message : 'Gagal menghubungi Biteship.',
    };
  }
}
