import { formatQty, rupiah } from './format';
import type {
  PricingMode,
  PromoCode,
  QuoteInput,
  QuoteLine,
  QuoteOption,
  QuoteResult,
  QuoteSelection,
  QuoteSnapshot,
  Service,
  ServiceOption,
  ServiceOptionGroup,
} from './types';

export const MAX_COUNT_PIECES = 10_000;

/** Opsi tarif untuk grup select_type 'count' (opsi aktif pertama). */
export function countGroupOption(group: ServiceOptionGroup): ServiceOption | undefined {
  return group.options.find((o) => o.active !== false);
}

/** Jumlah pcs gratis per pesanan untuk grup 'count'. */
export function countGroupFree(option: ServiceOption | undefined): number {
  return Math.max(0, Math.floor(Number(option?.free_qty ?? 0)));
}

function countDetail(free: number, count: number, chargeable: number, price: number): string {
  if (chargeable === 0) return `Gratis, ${free} pcs pertama`;
  if (free === 0) return `${count} pcs × ${rupiah(price)}`;
  return `${free} pcs pertama gratis · ${chargeable} pcs × ${rupiah(price)}`;
}

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return NaN;
  return Number(String(value).replace(/[^\d.,]/g, '').replace(',', '.'));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeSelection(selected: QuoteSelection | null | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!selected) return out;
  for (const [key, value] of Object.entries(selected)) {
    const list = Array.isArray(value) ? value : value ? [value] : [];
    const clean = Array.from(
      new Set(list.filter((v): v is string => typeof v === 'string' && v.length > 0)),
    );
    if (clean.length) out[key] = clean;
  }
  return out;
}

function emptyQuote(unit: string, error: string): QuoteResult {
  return {
    price: null,
    subtotal: null,
    qty: null,
    unitRate: null,
    area: null,
    unit,
    lines: [],
    options: [],
    snapshot: null,
    error,
  };
}

function optionDeltaDetail(option: ServiceOption, mode: PricingMode, unit: string): string {
  if (option.delta_basis === 'order' || mode === 'flat') {
    return option.price_delta === 0 ? 'Termasuk' : `+${rupiah(option.price_delta)} sekali`;
  }
  const suffix = mode === 'area' ? '/m²' : `/${unit}`;
  return option.price_delta === 0 ? 'Termasuk' : `+${rupiah(option.price_delta)}${suffix}`;
}

/** Normalisasi input jumlah grup 'count' menjadi bilangan bulat 0–MAX_COUNT_PIECES. */
export function clampCountInput(value: string): string {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return '0';
  return String(Math.min(n, MAX_COUNT_PIECES));
}

export function optionPriceLabel(service: Service, option: ServiceOption): string {
  const mode = service.pricing_model ?? 'flat';
  if (option.price_delta === 0) return 'Termasuk';
  const inCountGroup = (service.option_groups ?? []).some(
    (g) => g.select_type === 'count' && g.options.some((o) => o.code === option.code),
  );
  if (inCountGroup) return `+${rupiah(option.price_delta)}/pcs`;
  if (option.delta_basis === 'order' || mode === 'flat') return `+${rupiah(option.price_delta)}`;
  return `+${rupiah(option.price_delta)}/${mode === 'area' ? 'm²' : service.unit_label || 'unit'}`;
}

export function getDefaultSelection(service: Service): Record<string, string[]> {
  const defaults: Record<string, string[]> = {};
  for (const group of service.option_groups ?? []) {
    if (group.select_type === 'count') {
      const opt = countGroupOption(group);
      if (opt) defaults[group.code] = [String(countGroupFree(opt))];
      continue;
    }
    const picked = group.options.filter((opt) => opt.is_default).map((opt) => opt.code);
    if (picked.length > 0) {
      defaults[group.code] = group.select_type === 'single' ? [picked[0]] : picked;
    } else if (group.required && group.options.length > 0) {
      defaults[group.code] = [group.options[0].code];
    }
  }
  return defaults;
}

export function calculateQuote(service: Service, input: QuoteInput = {}): QuoteResult {
  const mode: PricingMode = service.pricing_model ?? 'flat';
  const unit = service.unit_label || (mode === 'area' ? 'm²' : 'unit');
  const rate = Number(service.price_from ?? 0);
  const groups = service.option_groups ?? [];
  const selected = normalizeSelection(input.selected);

  let multiplier = 1;
  let qty: number | null = null;
  let area: number | null = null;
  let width: number | null = null;
  let height: number | null = null;

  if (mode === 'area') {
    width = toNumber(input.widthCm);
    height = toNumber(input.heightCm);
    if (!Number.isFinite(width) || width <= 0) {
      return emptyQuote(unit, 'Isi lebar dalam cm (contoh: 300).');
    }
    if (!Number.isFinite(height) || height <= 0) {
      return emptyQuote(unit, 'Isi tinggi dalam cm (contoh: 100).');
    }
    if (width > 2000 || height > 2000) {
      return emptyQuote(unit, 'Ukuran maksimal 2000 cm (20 meter) per sisi.');
    }
    const minArea = Math.max(0.01, Number(service.min_area_m2 ?? 1));
    area = round2((width * height) / 10_000);
    multiplier = Math.max(minArea, area);
    qty = round2(multiplier);
  } else if (mode === 'per_unit') {
    qty = toNumber(input.qty);
    const minQty = Number(service.min_qty ?? 1);
    const maxQty = Number(service.max_qty ?? 10_000);
    if (!Number.isFinite(qty) || qty <= 0) {
      return emptyQuote(unit, `Isi jumlah dalam ${unit}.`);
    }
    if (qty < minQty) return emptyQuote(unit, `Minimal ${formatQty(minQty)} ${unit}.`);
    if (qty > maxQty) return emptyQuote(unit, `Maksimal ${formatQty(maxQty)} ${unit}.`);
    multiplier = qty;
  }

  if (rate <= 0) {
    return emptyQuote(
      unit,
      'Harga layanan menyesuaikan brief. Kirim detail kebutuhan agar admin mengonfirmasi harga.',
    );
  }

  const baseAmount = Math.round(rate * multiplier);
  const lines: QuoteLine[] = [];
  const options: QuoteOption[] = [];

  if (mode === 'area') {
    lines.push({
      label: service.name,
      detail: `${formatQty(multiplier)} m² × ${rupiah(rate)}`,
      amount: baseAmount,
    });
  } else if (mode === 'per_unit') {
    lines.push({
      label: service.name,
      detail: `${formatQty(multiplier)} ${unit} × ${rupiah(rate)}`,
      amount: baseAmount,
    });
  } else {
    lines.push({
      label: service.name,
      detail: 'Harga paket dasar',
      amount: baseAmount,
    });
  }

  let optionsSum = 0;

  for (const group of groups) {
    if (group.select_type === 'count') {
      const opt = countGroupOption(group);
      if (!opt) continue;
      const free = countGroupFree(opt);
      const raw = selected[group.code]?.[0] ?? String(free);
      const count = Number(raw);
      if (!/^\d+$/.test(raw) || count > MAX_COUNT_PIECES) {
        return emptyQuote(unit, `Jumlah ${group.label.toLowerCase()} harus bilangan bulat 0–${MAX_COUNT_PIECES}.`);
      }
      const chargeable = Math.max(0, count - free);
      const amount = Math.round(chargeable * opt.price_delta);
      optionsSum += amount;
      if (count > 0) {
        options.push({
          group: group.code,
          group_label: group.label,
          code: opt.code,
          label: `${count} pcs`,
          amount,
        });
        lines.push({
          label: `${group.label}: ${count} pcs`,
          detail: countDetail(free, count, chargeable, opt.price_delta),
          amount,
        });
      }
      continue;
    }

    const chosen = selected[group.code]?.length
      ? selected[group.code]
      : group.options.filter((o) => o.is_default).map((o) => o.code);

    if (group.select_type === 'single' && chosen.length > 1) {
      return emptyQuote(unit, `Pilih satu opsi untuk ${group.label}.`);
    }
    if (group.required && chosen.length === 0) {
      return emptyQuote(unit, `Pilih ${group.label.toLowerCase()} terlebih dahulu.`);
    }

    for (const code of chosen) {
      const opt = group.options.find((o) => o.code === code && o.active !== false);
      if (!opt) continue;
      const amount =
        opt.delta_basis === 'order' || mode === 'flat'
          ? Math.round(opt.price_delta)
          : Math.round(opt.price_delta * multiplier);

      optionsSum += amount;
      options.push({
        group: group.code,
        group_label: group.label,
        code: opt.code,
        label: opt.label,
        amount,
      });

      if (amount > 0) {
        lines.push({
          label: `${group.label}: ${opt.label}`,
          detail: optionDeltaDetail(opt, mode, unit),
          amount,
        });
      }
    }
  }

  const rawSubtotal = baseAmount + optionsSum;
  let total = rawSubtotal;
  let minAdjustment = 0;
  const minPrice = Number(service.min_price ?? 0);

  if (minPrice > 0 && total < minPrice) {
    minAdjustment = minPrice - total;
    total = minPrice;
    lines.push({
      label: 'Penyesuaian minimum order',
      detail: `Minimum ${rupiah(minPrice)}`,
      amount: minAdjustment,
    });
  }

  let roundingAdjustment = 0;
  const roundTo = Number(service.round_to ?? 0);
  if (roundTo > 0) {
    const rounded = Math.ceil((total - 0.000001) / roundTo) * roundTo;
    roundingAdjustment = rounded - total;
    if (roundingAdjustment > 0) {
      lines.push({
        label: `Pembulatan ke ${rupiah(roundTo)}`,
        amount: roundingAdjustment,
      });
      total = rounded;
    }
  }

  const measure: string[] = [];
  if (mode === 'area' && width != null && height != null) {
    measure.push(
      `Ukuran: ${formatQty(width)} × ${formatQty(height)} cm (${formatQty(area ?? 0)} m², tagih ${formatQty(multiplier)} m²)`,
    );
  } else if (mode === 'per_unit' && qty != null) {
    measure.push(`Jumlah: ${formatQty(qty)} ${unit}`);
  }
  for (const group of groups) {
    const chosen = options.filter((o) => o.group === group.code);
    if (chosen.length) {
      measure.push(`${group.label}: ${chosen.map((o) => o.label).join(', ')}`);
    }
  }

  const snapshot: QuoteSnapshot = {
    version: 1,
    mode,
    summary: measure.join('\n'),
    qty,
    unit,
    width_cm: width,
    height_cm: height,
    area_m2: area,
    rate,
    base_amount: baseAmount,
    lines,
    options,
    subtotal: rawSubtotal,
    min_adjustment: minAdjustment,
    rounding_adjustment: roundingAdjustment,
    total,
  };

  return {
    price: total,
    subtotal: rawSubtotal,
    qty,
    unitRate: rate,
    area,
    unit,
    lines,
    options,
    snapshot,
  };
}

export function priceLabel(service: Service): string {
  const rate = Math.round(Number(service.price_from ?? 0));
  const mode = service.pricing_model ?? 'flat';
  if (mode === 'area') {
    return rate > 0 ? `${rupiah(rate)}/m²` : 'Sesuai brief';
  }
  if (mode === 'per_unit' && service.unit_label) {
    return rate > 0 ? `${rupiah(rate)}/${service.unit_label}` : 'Sesuai brief';
  }
  return rate > 0 ? `Mulai ${rupiah(rate)}` : 'Sesuai brief';
}

export function calculatePromoDiscount(
  promo: PromoCode | null | undefined,
  subtotal: number | null | undefined,
): { discount: number; error?: string } {
  if (!promo) return { discount: 0, error: 'Kode promo tidak ditemukan.' };
  if (!promo.active) return { discount: 0, error: 'Kode promo sudah tidak aktif.' };
  const base = Number(subtotal ?? 0);
  if (base <= 0) return { discount: 0, error: 'Isi spesifikasi pesanan terlebih dahulu.' };
  if (promo.min_order > 0 && base < promo.min_order) {
    return {
      discount: 0,
      error: `Minimum order untuk kode ini ${rupiah(promo.min_order)}.`,
    };
  }
  let discount = 0;
  if (promo.type === 'percent') {
    discount = Math.round((base * Math.max(0, promo.value)) / 100);
    if (promo.max_discount != null && promo.max_discount > 0) {
      discount = Math.min(discount, Math.round(promo.max_discount));
    }
  } else {
    discount = Math.round(Math.max(0, promo.value));
  }
  return { discount: Math.max(0, Math.min(discount, base)) };
}
