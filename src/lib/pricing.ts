import { formatQty, rupiah } from './format';
import type {
  PricingMode,
  PricingWarning,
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

/**
 * Membaca rincian grup 'breakdown' (mis. jumlah pcs per ukuran). Nilai tersimpan sebagai
 * "kode:jumlah" (mis. "m:3"). Jika belum pernah diisi (undefined), dipakai opsi default dengan 1 pcs.
 * Daftar kosong berarti semua jumlah 0 dan dikembalikan sebagai peta kosong.
 * Mengembalikan peta kode → jumlah, atau pesan error.
 */
export function parseBreakdown(
  group: ServiceOptionGroup,
  values: string[] | undefined,
): Record<string, number> | string {
  const active = group.options.filter((o) => o.active !== false);
  if (values === undefined) {
    const def = active.find((o) => o.is_default) ?? active[0];
    return def ? { [def.code]: 1 } : `Isi ${group.label.toLowerCase()} terlebih dahulu.`;
  }
  const counts: Record<string, number> = {};
  for (const entry of values) {
    const [code, raw] = entry.split(':');
    if (!active.some((o) => o.code === code) || code in counts) {
      return `Pilihan ${group.label.toLowerCase()} tidak valid.`;
    }
    if (!/^\d+$/.test(raw ?? '') || Number(raw) > MAX_COUNT_PIECES) {
      return `Jumlah per pilihan ${group.label.toLowerCase()} harus bilangan bulat 0–${MAX_COUNT_PIECES}.`;
    }
    counts[code] = Number(raw);
  }
  return counts;
}

/** Mengubah peta jumlah menjadi nilai pilihan (hanya yang lebih dari 0). */
export function encodeBreakdown(counts: Record<string, number>): string[] {
  return Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([code, n]) => `${code}:${n}`);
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
    // Daftar kosong tetap disimpan: grup breakdown yang semua jumlahnya 0 harus terbaca 0, bukan kembali ke default.
    out[key] = clean;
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
    (g) => (g.select_type === 'count' || g.select_type === 'breakdown') && g.options.some((o) => o.code === option.code),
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
    if (group.select_type === 'breakdown') {
      const opt = group.options.find((o) => o.active !== false && o.is_default) ?? group.options.find((o) => o.active !== false);
      if (opt) defaults[group.code] = [`${opt.code}:1`];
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

  // Grup 'breakdown' menentukan jumlah pcs: total rincian = qty (tidak bisa tidak sinkron).
  const breakdownGroup = groups.find((g) => g.select_type === 'breakdown');
  let breakdownCounts: Record<string, number> | null = null;
  if (breakdownGroup) {
    const parsed = parseBreakdown(breakdownGroup, selected[breakdownGroup.code]);
    if (typeof parsed === 'string') return emptyQuote(unit, parsed);
    breakdownCounts = parsed;
  }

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
    qty = breakdownCounts
      ? Object.values(breakdownCounts).reduce((sum, n) => sum + n, 0)
      : toNumber(input.qty);
    const minQty = Number(service.min_qty ?? 1);
    const maxQty = Number(service.max_qty ?? 10_000);
    if (!Number.isFinite(qty) || qty <= 0) {
      return emptyQuote(unit, breakdownCounts ? 'Isi rincian minimal 1 pcs.' : `Isi jumlah dalam ${unit}.`);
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
    if (group.select_type === 'breakdown') {
      const counts = breakdownCounts ?? {};
      for (const opt of group.options) {
        const count = opt.active === false ? 0 : (counts[opt.code] ?? 0);
        if (count <= 0) continue;
        const amount = Math.round(count * opt.price_delta);
        optionsSum += amount;
        options.push({
          group: group.code,
          group_label: group.label,
          code: opt.code,
          label: `${opt.label} (${count} pcs)`,
          amount,
        });
        if (amount > 0) {
          lines.push({
            label: `${group.label}: ${opt.label}`,
            detail: `${count} pcs × +${rupiah(opt.price_delta)}/pcs`,
            amount,
          });
        }
      }
      continue;
    }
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

/** Membaca angka minimum yang disebut di catatan harga, mis. "Minimum cetak 100 lembar". */
export function parsePriceNoteMinimum(
  note: string | null | undefined,
): { qty: number; unit: string } | null {
  const text = String(note ?? '');
  const match = /minim(?:al|um)\s*(?:cetak\s*)?(\d[\d.,]*)\s*(lembar|pcs|buah|unit|eksemplar|m²|meter)/i.exec(text);
  if (!match) return null;
  const qty = Number(match[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  if (!Number.isFinite(qty) || qty <= 0) return null;
  return { qty, unit: match[2].toLowerCase() };
}

/**
 * Audit konfigurasi harga per layanan. Dipakai admin sebelum mengubah katalog:
 * menangkap aturan minimum yang tidak ditegakkan mesin harga, opsi kosong, dan
 * angka yang saling bertentangan. Tidak mengubah data apa pun.
 */
export function auditServicePricing(services: readonly Service[]): PricingWarning[] {
  const warnings: PricingWarning[] = [];
  for (const service of services) {
    const mode = service.pricing_model ?? 'flat';
    const unit = service.unit_label || (mode === 'area' ? 'm²' : 'unit');
    const rate = Number(service.price_from ?? 0);
    const minQty = Number(service.min_qty ?? 1);
    const maxQty = Number(service.max_qty ?? 10_000);
    const minPrice = Number(service.min_price ?? 0);
    const roundTo = Number(service.round_to ?? 0);
    const minArea = Number(service.min_area_m2 ?? 1);
    const add = (level: 'error' | 'warn', code: string, message: string) => {
      warnings.push({
        service_id: service.id,
        service_name: service.name,
        level,
        code,
        message,
      });
    };

    if (mode === 'per_unit') {
      if (!Number.isFinite(minQty) || minQty < 1) {
        add('error', 'min_qty_invalid', `Minimum jumlah harus minimal 1 ${unit} (sekarang ${minQty}).`);
      }
      if (!Number.isFinite(maxQty) || maxQty < 1 || maxQty < minQty) {
        add('error', 'max_qty_invalid', `Maksimum jumlah (${maxQty}) lebih kecil dari minimum (${minQty}).`);
      }
    }

    if (mode === 'area') {
      if (!Number.isFinite(minArea) || minArea < 0.01) {
        add('error', 'min_area_invalid', 'Luas minimum harus lebih besar dari 0 m².');
      }
      if (rate <= 0) {
        add('error', 'rate_missing', 'Model harga area tanpa tarif per m² akan selalu ditolak kalkulator.');
      }
    }

    if (minPrice > 0 && rate > 0) {
      const lowestBillable = mode === 'area' ? rate * Math.max(minArea, 0.01) : rate;
      if (minPrice < lowestBillable) {
        add(
          'warn',
          'min_price_below_rate',
          `Harga minimum ${rupiah(minPrice)} lebih kecil dari tagihan terendah ${rupiah(lowestBillable)}, jadi minimum order tidak pernah berlaku.`,
        );
      }
    }

    if (roundTo > 0 && roundTo % 100 !== 0) {
      add('warn', 'round_to_odd', `Pembulatan ${rupiah(roundTo)} bukan kelipatan Rp100.`);
    }

    const seenCodes = new Set<string>();
    for (const group of service.option_groups ?? []) {
      const active = group.options.filter((option) => option.active !== false);
      if (active.length === 0) {
        add('error', 'group_empty', `Grup opsi "${group.label}" tidak punya opsi aktif.`);
      }
      for (const option of group.options) {
        if (seenCodes.has(`${group.code}:${option.code}`)) {
          add('error', 'option_duplicate', `Kode opsi "${option.code}" dipakai lebih dari sekali di grup "${group.label}".`);
        }
        seenCodes.add(`${group.code}:${option.code}`);
      }
      if (group.select_type === 'count') {
        const pricingOption = countGroupOption(group);
        if (pricingOption && pricingOption.price_delta <= 0 && countGroupFree(pricingOption) === 0) {
          add('warn', 'count_rate_zero', `Grup jumlah "${group.label}" tidak menambah biaya apa pun.`);
        }
      }
    }

    const note = parsePriceNoteMinimum(service.price_note);
    if (note && mode === 'per_unit' && note.qty !== minQty) {
      add(
        'warn',
        'min_qty_note_mismatch',
        `Catatan harga menyebut minimum ${formatQty(note.qty)} ${note.unit}, tetapi minimum order di mesin harga ${formatQty(minQty)} ${unit}.`,
      );
    }
  }
  return warnings;
}

export function summarizePricingAudit(
  warnings: readonly PricingWarning[],
  checked: number,
): { warnings: PricingWarning[]; checked: number; errors: number } {
  return {
    warnings: [...warnings],
    checked,
    errors: warnings.filter((warning) => warning.level === 'error').length,
  };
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
