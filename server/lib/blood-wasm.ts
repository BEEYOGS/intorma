/**
 * Runtime bridge ke modul WebAssembly hasil kompilasi Blood Lang
 * (`blood/` -> `public/wasm/intorma_core.wasm`, 5.3 KB).
 *
 * Berjalan di sisi server Node.js sehingga CSP browser (`script-src 'self'`)
 * tetap ketat tanpa `'wasm-unsafe-eval'`.
 */
import fs from 'node:fs';
import path from 'node:path';

interface BloodWasmExports {
  intorma_wa_name_update_code: (currentIsPlaceholder: bigint, candidateIsPlaceholder: bigint) => bigint;
  intorma_wa_receipt_code: (
    ackCode: bigint,
    isPending: bigint,
    hasWaId: bigint,
    createdLePeerRead: bigint,
  ) => bigint;
  intorma_midtrans_402_fallback: (httpStatus: bigint) => bigint;
  intorma_matches_invoice_amt: (
    notificationAmt: bigint,
    transactionAmt: bigint,
    invoiceAmt: bigint,
    orderAmt: bigint,
  ) => bigint;
  intorma_wa_receipt_transition_allowed?: (currentCode: bigint, nextCode: bigint) => bigint;
  intorma_inbox_can_send_remote?: (
    isInternalNote: bigint,
    isConnected: bigint,
    hasCapability: bigint,
  ) => bigint;
  intorma_chargeable_weight_g?: (
    actualGrams: bigint,
    lengthCm: bigint,
    widthCm: bigint,
    heightCm: bigint,
  ) => bigint;
  intorma_est_prod_days?: (
    queueCount: bigint,
    dailyCapacity: bigint,
    isExpress: bigint,
  ) => bigint;
  intorma_webhook_backoff_sec?: (attempt: bigint) => bigint;
  intorma_spanduk_area_total?: (widthCm: bigint, heightCm: bigint, rate: bigint) => bigint;
  intorma_impose_sheets?: (
    sheetW: bigint,
    sheetH: bigint,
    itemW: bigint,
    itemH: bigint,
    qty: bigint,
  ) => bigint;
  intorma_rfm_total?: (days: bigint, count: bigint, spent: bigint) => bigint;
  intorma_thr_allowance?: (tenureMonths: bigint, fixedWage: bigint) => bigint;
  intorma_churn_score?: (
    daysSinceLast: bigint,
    avgCycleDays: bigint,
    orderCount: bigint,
    complaints: bigint,
  ) => bigint;
  intorma_runway_tenths?: (
    cashReserve: bigint,
    monthlyBurn: bigint,
    expectedRev: bigint,
  ) => bigint;
  intorma_bundle_discount_amt?: (normalTotal: bigint, discountPct: bigint) => bigint;
  intorma_bundle_final_total?: (normalTotal: bigint, discountPct: bigint) => bigint;
  intorma_bundle_theme_code?: (index: bigint, isFeatured: bigint) => bigint;
  intorma_bca_account_valid?: (digitCount: bigint) => bigint;
  intorma_qris_checkout_mode?: (hasQr: bigint, hasVa: bigint, hasRedirect: bigint) => bigint;
  intorma_qris_urgency_level?: (secondsLeft: bigint) => bigint;
  intorma_tax_dpp?: (amount: bigint, ppnRatePct: bigint, ppnIncluded: bigint) => bigint;
  intorma_tax_ppn?: (amount: bigint, ppnRatePct: bigint, ppnIncluded: bigint) => bigint;
  intorma_tax_pph23?: (amount: bigint, ppnRatePct: bigint, ppnIncluded: bigint) => bigint;
  intorma_tax_net_payable?: (
    amount: bigint,
    ppnRatePct: bigint,
    ppnIncluded: bigint,
    applyPph23: bigint,
  ) => bigint;
  intorma_dp_split_amount?: (totalAmount: bigint, dpPercent: bigint) => bigint;
  intorma_round_pretty_price?: (value: bigint, step: bigint) => bigint;
  intorma_express_surcharge?: (basePrice: bigint, tierCode: bigint) => bigint;
  intorma_express_final_price?: (basePrice: bigint, tierCode: bigint) => bigint;
  intorma_bulk_discount_pct?: (qty: bigint) => bigint;
  intorma_bulk_net_total?: (unitPrice: bigint, qty: bigint) => bigint;
  intorma_preflight_dpi?: (
    pixelW: bigint,
    pixelH: bigint,
    targetWX100: bigint,
    targetHX100: bigint,
  ) => bigint;
  intorma_preflight_grade?: (
    pixelW: bigint,
    pixelH: bigint,
    targetWX100: bigint,
    targetHX100: bigint,
    isOutdoor: bigint,
  ) => bigint;
  intorma_loyalty_tier_code?: (totalSpend: bigint) => bigint;
  intorma_loyalty_points?: (totalSpend: bigint) => bigint;
  intorma_sticker_per_sheet?: (itemWMm: bigint, itemHMm: bigint, gapMm: bigint) => bigint;
  intorma_sticker_sheets_needed?: (
    itemWMm: bigint,
    itemHMm: bigint,
    gapMm: bigint,
    qty: bigint,
  ) => bigint;
  intorma_margin_min_price?: (hpp: bigint) => bigint;
  intorma_margin_status_code?: (hpp: bigint, sellingPrice: bigint) => bigint;
  intorma_seasonal_cashback?: (
    amount: bigint,
    minOrder: bigint,
    pct: bigint,
    maxCashback: bigint,
  ) => bigint;
}

let cachedExports: BloodWasmExports | null | undefined;
let loadPromise: Promise<BloodWasmExports | null> | null = null;

function findWasmPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'wasm', 'intorma_core.wasm'),
    path.resolve(process.cwd(), 'dist', 'wasm', 'intorma_core.wasm'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
  }
  return null;
}

export async function loadBloodWasm(): Promise<BloodWasmExports | null> {
  if (cachedExports !== undefined) return cachedExports;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const filePath = findWasmPath();
      if (!filePath) {
        cachedExports = null;
        return null;
      }
      const bytes = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
      const { instance } = await WebAssembly.instantiate(bytes, {});
      const exportsObj = instance.exports as unknown as Partial<BloodWasmExports>;
      if (typeof exportsObj.intorma_wa_name_update_code !== 'function') {
        cachedExports = null;
        return null;
      }
      cachedExports = exportsObj as BloodWasmExports;
      return cachedExports;
    } catch {
      cachedExports = null;
      return null;
    }
  })();
  return loadPromise;
}

/**
 * Keputusan pembaruan nama kontak WA lewat modul Blood WASM:
 * - `0`: pertahankan nama sekarang (kandidat placeholder/kosong)
 * - `1`: upgrade nama placeholder menjadi nama asli
 * - `2`: perbarui nama asli dengan nama asli baru
 */
export async function bloodWaNameUpdateCode(
  currentIsPlaceholder: boolean,
  candidateIsPlaceholder: boolean,
): Promise<{ code: 0 | 1 | 2; engine: 'blood-wasm' | 'ts-fallback' }> {
  const wasm = await loadBloodWasm();
  if (wasm) {
    const code = Number(
      wasm.intorma_wa_name_update_code(
        currentIsPlaceholder ? 1n : 0n,
        candidateIsPlaceholder ? 1n : 0n,
      ),
    );
    return {
      code: (code === 1 ? 1 : code === 2 ? 2 : 0) as 0 | 1 | 2,
      engine: 'blood-wasm',
    };
  }
  const fallback: 0 | 1 | 2 = candidateIsPlaceholder ? 0 : currentIsPlaceholder ? 1 : 2;
  return { code: fallback, engine: 'ts-fallback' };
}

export type BloodReceiptCode = 0 | 1 | 2 | 3;

/**
 * Keputusan status centang pesan keluar lewat modul Blood WASM (paritas
 * `resolveMessageReceipt` di klien):
 * - `0`: pending (belum terkirim)
 * - `1`: sent (satu centang abu-abu)
 * - `2`: delivered (dua centang abu-abu)
 * - `3`: read (dua centang biru)
 */
export async function bloodWaReceiptCode(
  ackCode: number,
  isPending: boolean,
  hasWaId: boolean,
  createdLePeerRead: boolean,
): Promise<{ code: BloodReceiptCode; engine: 'blood-wasm' | 'ts-fallback' }> {
  const ack = Number.isFinite(ackCode) ? Math.trunc(ackCode) : 0;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_wa_receipt_code === 'function') {
    const raw = Number(
      wasm.intorma_wa_receipt_code(
        BigInt(ack),
        isPending ? 1n : 0n,
        hasWaId ? 1n : 0n,
        createdLePeerRead ? 1n : 0n,
      ),
    );
    if (raw >= 0 && raw <= 3) {
      return { code: raw as BloodReceiptCode, engine: 'blood-wasm' };
    }
  }
  const fallback: BloodReceiptCode = isPending
    ? 0
    : ack >= 3 || createdLePeerRead
      ? 3
      : ack === 2 || hasWaId
        ? 2
        : 1;
  return { code: fallback, engine: 'ts-fallback' };
}

export function receiptStatusToBloodCode(status: '' | 'sent' | 'delivered' | 'read' | string): BloodReceiptCode {
  if (status === 'read') return 3;
  if (status === 'delivered') return 2;
  if (status === 'sent') return 1;
  return 0;
}

/**
 * Penjaga transisi receipt monotonik lewat Blood WASM:
 * receipt terlambat dari webhook tidak pernah boleh menurunkan status
 * (mis. read -> delivered -> sent).
 */
export async function bloodWaReceiptTransitionAllowed(
  currentCode: number,
  nextCode: number,
): Promise<{ allowed: boolean; engine: 'blood-wasm' | 'ts-fallback' }> {
  const cur = Number.isFinite(currentCode) ? Math.trunc(currentCode) : -1;
  const nxt = Number.isFinite(nextCode) ? Math.trunc(nextCode) : -1;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_wa_receipt_transition_allowed === 'function') {
    const allowed = wasm.intorma_wa_receipt_transition_allowed(BigInt(cur), BigInt(nxt)) !== 0n;
    return { allowed, engine: 'blood-wasm' };
  }
  const allowed = cur >= 0 && cur <= 3 && nxt >= 0 && nxt <= 3 && nxt >= cur;
  return { allowed, engine: 'ts-fallback' };
}

/**
 * Penjaga pengiriman remote inbox lewat Blood WASM:
 * catatan internal tim TIDAK pernah boleh dikirim ke provider WhatsApp.
 */
export async function bloodInboxCanSendRemote(
  isInternalNote: boolean,
  isConnected: boolean,
  hasCapability: boolean,
): Promise<{ allowed: boolean; engine: 'blood-wasm' | 'ts-fallback' }> {
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_inbox_can_send_remote === 'function') {
    const allowed =
      wasm.intorma_inbox_can_send_remote(
        isInternalNote ? 1n : 0n,
        isConnected ? 1n : 0n,
        hasCapability ? 1n : 0n,
      ) !== 0n;
    return { allowed, engine: 'blood-wasm' };
  }
  return {
    allowed: !isInternalNote && isConnected && hasCapability,
    engine: 'ts-fallback',
  };
}

/**
 * Hitung berat tagih (chargeable weight) kurir Indonesia via Blood WASM:
 * max(actual_grams, ceil((length_cm * width_cm * height_cm) / 6)).
 */
export async function bloodChargeableWeightGrams(
  actualGrams: number,
  lengthCm = 0,
  widthCm = 0,
  heightCm = 0,
): Promise<{ grams: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const actual = Number.isFinite(actualGrams) && actualGrams > 0 ? Math.round(actualGrams) : 0;
  const l = Number.isFinite(lengthCm) && lengthCm > 0 ? Math.round(lengthCm) : 0;
  const w = Number.isFinite(widthCm) && widthCm > 0 ? Math.round(widthCm) : 0;
  const h = Number.isFinite(heightCm) && heightCm > 0 ? Math.round(heightCm) : 0;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_chargeable_weight_g === 'function') {
    const grams = Number(
      wasm.intorma_chargeable_weight_g(BigInt(actual), BigInt(l), BigInt(w), BigInt(h)),
    );
    if (Number.isFinite(grams) && grams >= 0) {
      return { grams, engine: 'blood-wasm' };
    }
  }
  const volGrams = l > 0 && w > 0 && h > 0 ? Math.ceil((l * w * h) / 6) : 0;
  return { grams: Math.max(actual, volGrams), engine: 'ts-fallback' };
}

/**
 * Estimasi hari kerja produksi dari jumlah antrean & kapasitas harian via Blood WASM.
 */
export async function bloodEstimateProductionDays(
  queueCount: number,
  dailyCapacity: number,
  isExpress = false,
): Promise<{ days: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const q = Number.isFinite(queueCount) && queueCount > 0 ? Math.round(queueCount) : 0;
  const cap = Number.isFinite(dailyCapacity) && dailyCapacity > 0 ? Math.round(dailyCapacity) : 1;
  const exp = isExpress ? 1 : 0;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_est_prod_days === 'function') {
    const days = Number(wasm.intorma_est_prod_days(BigInt(q), BigInt(cap), BigInt(exp)));
    if (Number.isFinite(days) && days >= 1) {
      return { days, engine: 'blood-wasm' };
    }
  }
  const fallback = isExpress
    ? Math.min(3, Math.floor(q / (cap * 2)) + 1)
    : Math.min(30, Math.floor((q + cap - 1) / cap) + 1);
  return { days: Math.max(1, fallback), engine: 'ts-fallback' };
}

/**
 * Penjadwalan exponential backoff retry webhook (detik) via Blood WASM:
 * 1->5s, 2->10s, 3->20s, 4->40s, 5->80s, 6->160s, >=7->300s.
 */
export async function bloodWebhookBackoffSec(
  attempt: number,
): Promise<{ seconds: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const n = Number.isFinite(attempt) ? Math.trunc(attempt) : 1;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_webhook_backoff_sec === 'function') {
    const seconds = Number(wasm.intorma_webhook_backoff_sec(BigInt(n)));
    if (Number.isFinite(seconds) && seconds >= 5 && seconds <= 300) {
      return { seconds, engine: 'blood-wasm' };
    }
  }
  const fallback = n <= 1 ? 5 : n >= 7 ? 300 : Math.min(300, 5 * 2 ** (n - 1));
  return { seconds: fallback, engine: 'ts-fallback' };
}

function toSafeInt(v: number, fallback = 0): number {
  return Number.isFinite(v) ? Math.trunc(v) : fallback;
}

/** Hitung total spanduk area (min 1 m²) via Blood WASM (`checked_area_total`). */
export async function bloodSpandukAreaTotal(
  widthCm: number,
  heightCm: number,
  rate: number,
): Promise<{ total: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const w = toSafeInt(widthCm);
  const h = toSafeInt(heightCm);
  const r = toSafeInt(rate);
  if (w <= 0 || h <= 0 || w > 2000 || h > 2000 || r <= 0) {
    return { total: 0, engine: 'ts-fallback' };
  }
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_spanduk_area_total === 'function') {
    return {
      total: Number(wasm.intorma_spanduk_area_total(BigInt(w), BigInt(h), BigInt(r))),
      engine: 'blood-wasm',
    };
  }
  const rawAreaX100 = Math.floor((w * h + 50) / 100);
  const chargedX100 = Math.max(100, rawAreaX100);
  return { total: Math.floor((r * chargedX100 + 50) / 100), engine: 'ts-fallback' };
}

/** Hitung kebutuhan lembar imposisi cetak (bleed 2mm, gap 2mm) via Blood WASM. */
export async function bloodImposeSheets(
  sheetW: number,
  sheetH: number,
  itemW: number,
  itemH: number,
  qty: number,
): Promise<{ sheets: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const sw = toSafeInt(sheetW);
  const sh = toSafeInt(sheetH);
  const iw = toSafeInt(itemW);
  const ih = toSafeInt(itemH);
  const q = toSafeInt(qty);
  if (sw <= 0 || sh <= 0 || iw <= 0 || ih <= 0 || q <= 0) {
    return { sheets: 0, engine: 'ts-fallback' };
  }
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_impose_sheets === 'function') {
    return {
      sheets: Number(
        wasm.intorma_impose_sheets(BigInt(sw), BigInt(sh), BigInt(iw), BigInt(ih), BigInt(q)),
      ),
      engine: 'blood-wasm',
    };
  }
  const fit = (outer: number, cell: number) =>
    cell <= 0 || outer < cell ? 0 : Math.floor((outer + 2) / (cell + 2));
  const cw = iw + 4;
  const ch = ih + 4;
  const perSheet = Math.max(fit(sw, cw) * fit(sh, ch), fit(sw, ch) * fit(sh, cw));
  return { sheets: perSheet > 0 ? Math.ceil(q / perSheet) : 0, engine: 'ts-fallback' };
}

/** Skor RFM pelanggan (3–15) via Blood WASM. */
export async function bloodRfmTotal(
  daysSinceLastOrder: number,
  orderCount: number,
  totalSpent: number,
): Promise<{ total: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const d = Math.max(0, toSafeInt(daysSinceLastOrder));
  const c = Math.max(0, toSafeInt(orderCount));
  const s = Math.max(0, toSafeInt(totalSpent));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_rfm_total === 'function') {
    return {
      total: Number(wasm.intorma_rfm_total(BigInt(d), BigInt(c), BigInt(s))),
      engine: 'blood-wasm',
    };
  }
  const r = d <= 14 ? 5 : d <= 30 ? 4 : d <= 60 ? 3 : d <= 120 ? 2 : 1;
  const f = c >= 12 ? 5 : c >= 7 ? 4 : c >= 4 ? 3 : c >= 2 ? 2 : 1;
  const m = s >= 10_000_000 ? 5 : s >= 4_000_000 ? 4 : s >= 1_500_000 ? 3 : s >= 500_000 ? 2 : 1;
  return { total: r + f + m, engine: 'ts-fallback' };
}

/** Perhitungan tunjangan THR proporsional (integer rupiah) via Blood WASM. */
export async function bloodThrAllowance(
  tenureMonths: number,
  fixedWage: number,
): Promise<{ amount: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const months = toSafeInt(tenureMonths);
  const wage = Math.max(0, toSafeInt(fixedWage));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_thr_allowance === 'function') {
    return {
      amount: Number(wasm.intorma_thr_allowance(BigInt(months), BigInt(wage))),
      engine: 'blood-wasm',
    };
  }
  const amount = months < 1 ? 0 : months >= 12 ? wage : Math.floor((months * wage + 6) / 12);
  return { amount, engine: 'ts-fallback' };
}

/** Skor risiko churn pelanggan (0–100) via Blood WASM. */
export async function bloodChurnScore(
  daysSinceLast: number,
  avgCycleDays: number,
  orderCount: number,
  complaints: number,
): Promise<{ score: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const days = Math.max(0, toSafeInt(daysSinceLast));
  const rawCycle = toSafeInt(avgCycleDays);
  const cycle = Math.max(7, rawCycle === 0 ? 30 : rawCycle);
  const count = Math.max(0, toSafeInt(orderCount));
  const comp = Math.max(0, toSafeInt(complaints));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_churn_score === 'function') {
    return {
      score: Number(
        wasm.intorma_churn_score(BigInt(days), BigInt(rawCycle), BigInt(count), BigInt(comp)),
      ),
      engine: 'blood-wasm',
    };
  }
  let score = 0;
  if (days >= cycle * 3) score += 65;
  else if (days >= cycle * 2) score += 45;
  else if (days * 10 >= cycle * 12) score += 25;
  if (comp > 0) score += 25;
  if (count <= 1 && days > 45) score += 15;
  return { score: Math.min(100, score), engine: 'ts-fallback' };
}

/** Runway kas dalam persepuluhan bulan (-1 bila arus kas surplus/impas) via Blood WASM. */
export async function bloodRunwayTenths(
  cashReserve: number,
  monthlyBurn: number,
  expectedRevenue: number,
): Promise<{ tenths: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const reserve = Math.max(0, toSafeInt(cashReserve));
  const burn = Math.max(0, toSafeInt(monthlyBurn));
  const rev = Math.max(0, toSafeInt(expectedRevenue));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_runway_tenths === 'function') {
    return {
      tenths: Number(wasm.intorma_runway_tenths(BigInt(reserve), BigInt(burn), BigInt(rev))),
      engine: 'blood-wasm',
    };
  }
  const netBurn = burn - rev;
  if (netBurn <= 0) return { tenths: -1, engine: 'ts-fallback' };
  return {
    tenths: Math.floor((reserve * 10 + Math.floor(netBurn / 2)) / netBurn),
    engine: 'ts-fallback',
  };
}

/** Diskon paket bundling/langganan via Blood WASM (persen dibatasi 0–50%). */
export async function bloodBundleDiscountAmt(
  normalTotal: number,
  discountPct: number,
): Promise<{ amount: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const base = Math.max(0, toSafeInt(normalTotal));
  const pct = Math.min(50, Math.max(0, toSafeInt(discountPct)));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_bundle_discount_amt === 'function') {
    return {
      amount: Number(wasm.intorma_bundle_discount_amt(BigInt(base), BigInt(pct))),
      engine: 'blood-wasm',
    };
  }
  return { amount: Math.floor((base * pct + 50) / 100), engine: 'ts-fallback' };
}

/** Total akhir paket bundling/langganan via Blood WASM. */
export async function bloodBundleFinalTotal(
  normalTotal: number,
  discountPct: number,
): Promise<{ total: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const base = Math.max(0, toSafeInt(normalTotal));
  const pct = Math.min(50, Math.max(0, toSafeInt(discountPct)));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_bundle_final_total === 'function') {
    return {
      total: Number(wasm.intorma_bundle_final_total(BigInt(base), BigInt(pct))),
      engine: 'blood-wasm',
    };
  }
  const disc = Math.floor((base * pct + 50) / 100);
  return { total: Math.max(0, base - disc), engine: 'ts-fallback' };
}

/** Kode tema warna kartu langganan bertumpuk (0–3) via Blood WASM. */
export async function bloodBundleThemeCode(
  index: number,
  isFeatured: boolean,
): Promise<{ code: 0 | 1 | 2 | 3; engine: 'blood-wasm' | 'ts-fallback' }> {
  const idx = Math.max(0, toSafeInt(index));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_bundle_theme_code === 'function') {
    const raw = Number(wasm.intorma_bundle_theme_code(BigInt(idx), isFeatured ? 1n : 0n));
    return { code: (raw >= 0 && raw <= 3 ? raw : 0) as 0 | 1 | 2 | 3, engine: 'blood-wasm' };
  }
  return { code: (isFeatured ? 1 : idx % 4) as 0 | 1 | 2 | 3, engine: 'ts-fallback' };
}

/** Validasi jumlah digit rekening BCA (standar 10 digit) via Blood WASM. */
export async function bloodBcaAccountValid(
  digitCount: number,
): Promise<{ valid: boolean; engine: 'blood-wasm' | 'ts-fallback' }> {
  const count = Math.max(0, toSafeInt(digitCount));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_bca_account_valid === 'function') {
    return { valid: wasm.intorma_bca_account_valid(BigInt(count)) !== 0n, engine: 'blood-wasm' };
  }
  return { valid: count === 10, engine: 'ts-fallback' };
}

/** Mode tampilan checkout QRIS (1 QR-only, 2 VA, 3 Snap fallback, 0 idle) via Blood WASM. */
export async function bloodQrisCheckoutMode(
  hasQr: boolean,
  hasVa: boolean,
  hasRedirect: boolean,
): Promise<{ mode: 0 | 1 | 2 | 3; engine: 'blood-wasm' | 'ts-fallback' }> {
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_qris_checkout_mode === 'function') {
    const raw = Number(
      wasm.intorma_qris_checkout_mode(hasQr ? 1n : 0n, hasVa ? 1n : 0n, hasRedirect ? 1n : 0n),
    );
    return { mode: (raw >= 0 && raw <= 3 ? raw : 0) as 0 | 1 | 2 | 3, engine: 'blood-wasm' };
  }
  const fallback = hasQr ? 1 : hasVa ? 2 : hasRedirect ? 3 : 0;
  return { mode: fallback as 0 | 1 | 2 | 3, engine: 'ts-fallback' };
}

/** Level urgensi countdown QRIS (0 normal, 1 <5m, 2 habis) via Blood WASM. */
export async function bloodQrisUrgencyLevel(
  secondsLeft: number,
): Promise<{ level: 0 | 1 | 2; engine: 'blood-wasm' | 'ts-fallback' }> {
  const sec = toSafeInt(secondsLeft);
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_qris_urgency_level === 'function') {
    const raw = Number(wasm.intorma_qris_urgency_level(BigInt(sec)));
    return { level: (raw >= 0 && raw <= 2 ? raw : 0) as 0 | 1 | 2, engine: 'blood-wasm' };
  }
  const fallback = sec <= 0 ? 2 : sec < 300 ? 1 : 0;
  return { level: fallback as 0 | 1 | 2, engine: 'ts-fallback' };
}

/** Perhitungan faktur pajak PPN & PPh 23 via Blood WASM (paritas `tax-invoice.ts`). */
export async function bloodTaxInvoice(input: {
  amount: number;
  ppnRatePercent?: number;
  ppnIncluded?: boolean;
  applyPph23?: boolean;
}): Promise<{
  dpp: number;
  ppnAmount: number;
  grossTotal: number;
  pph23Amount: number;
  netPayable: number;
  engine: 'blood-wasm' | 'ts-fallback';
}> {
  const raw = Math.max(0, toSafeInt(input.amount));
  const rate = Math.min(50, Math.max(0, toSafeInt(input.ppnRatePercent ?? 11)));
  const inc = input.ppnIncluded ? 1n : 0n;
  const pph = input.applyPph23 ? 1n : 0n;
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_tax_dpp === 'function' &&
    typeof wasm.intorma_tax_ppn === 'function' &&
    typeof wasm.intorma_tax_pph23 === 'function' &&
    typeof wasm.intorma_tax_net_payable === 'function'
  ) {
    const dpp = Number(wasm.intorma_tax_dpp(BigInt(raw), BigInt(rate), inc));
    const ppnAmount = Number(wasm.intorma_tax_ppn(BigInt(raw), BigInt(rate), inc));
    const pph23Amount = input.applyPph23
      ? Number(wasm.intorma_tax_pph23(BigInt(raw), BigInt(rate), inc))
      : 0;
    const netPayable = Number(wasm.intorma_tax_net_payable(BigInt(raw), BigInt(rate), inc, pph));
    return {
      dpp,
      ppnAmount,
      grossTotal: dpp + ppnAmount,
      pph23Amount,
      netPayable,
      engine: 'blood-wasm',
    };
  }
  const rateDec = rate / 100;
  const dpp = input.ppnIncluded ? Math.round(raw / (1 + rateDec)) : raw;
  const ppnAmount = Math.round(dpp * rateDec);
  const grossTotal = dpp + ppnAmount;
  const pph23Amount = input.applyPph23 ? Math.round(dpp * 0.02) : 0;
  return {
    dpp,
    ppnAmount,
    grossTotal,
    pph23Amount,
    netPayable: Math.max(0, grossTotal - pph23Amount),
    engine: 'ts-fallback',
  };
}

/** Nominal DP (dibulatkan ke atas kelipatan Rp1.000) via Blood WASM (paritas `dp-split.ts`). */
export async function bloodDpSplit(
  totalAmount: number,
  dpPercent = 50,
): Promise<{ dpAmount: number; remainingAmount: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const total = Math.max(0, toSafeInt(totalAmount));
  const pct = Math.min(100, Math.max(0, toSafeInt(dpPercent)));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_dp_split_amount === 'function') {
    const dpAmount = Number(wasm.intorma_dp_split_amount(BigInt(total), BigInt(pct)));
    return { dpAmount, remainingAmount: Math.max(0, total - dpAmount), engine: 'blood-wasm' };
  }
  const dpAmount =
    pct >= 100 || total === 0
      ? total
      : pct <= 0
        ? 0
        : Math.min(total, Math.ceil(((total * pct) / 100) / 1000) * 1000);
  return { dpAmount, remainingAmount: Math.max(0, total - dpAmount), engine: 'ts-fallback' };
}

/** Pembulatan harga jual cantik (kelipatan 500/1.000/5.000) via Blood WASM (paritas `price-tier.ts`). */
export async function bloodRoundPrettyPrice(
  value: number,
  step: 500 | 1000 | 5000 = 1000,
): Promise<{ price: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const clean = Math.max(0, toSafeInt(value));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_round_pretty_price === 'function') {
    return {
      price: Number(wasm.intorma_round_pretty_price(BigInt(clean), BigInt(step))),
      engine: 'blood-wasm',
    };
  }
  return { price: clean === 0 ? 0 : Math.ceil(clean / step) * step, engine: 'ts-fallback' };
}

/** Biaya tambahan & harga akhir express/kilat via Blood WASM (paritas `express-tier.ts`). */
export async function bloodExpressQuote(
  basePrice: number,
  tierCode: 0 | 1 | 2,
): Promise<{ surcharge: number; finalPrice: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const base = Math.max(0, toSafeInt(basePrice));
  const code = tierCode === 1 ? 1n : tierCode === 2 ? 2n : 0n;
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_express_surcharge === 'function' &&
    typeof wasm.intorma_express_final_price === 'function'
  ) {
    const surcharge = Number(wasm.intorma_express_surcharge(BigInt(base), code));
    const finalPrice = Number(wasm.intorma_express_final_price(BigInt(base), code));
    return { surcharge, finalPrice, engine: 'blood-wasm' };
  }
  const surcharge =
    code === 0n
      ? 0
      : code === 1n
        ? Math.max(15_000, Math.round((base * 25) / 100))
        : Math.max(30_000, Math.round((base * 50) / 100));
  return { surcharge, finalPrice: base + surcharge, engine: 'ts-fallback' };
}

/** Diskon grosir bertingkat via Blood WASM (paritas `wholesale-tier.ts`). */
export async function bloodBulkDiscount(
  unitPrice: number,
  qty: number,
): Promise<{
  discountPercent: number;
  gross: number;
  discountAmount: number;
  net: number;
  engine: 'blood-wasm' | 'ts-fallback';
}> {
  const price = Math.max(0, toSafeInt(unitPrice));
  const safeQty = Math.max(1, toSafeInt(qty));
  const gross = price * safeQty;
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_bulk_discount_pct === 'function' &&
    typeof wasm.intorma_bulk_net_total === 'function'
  ) {
    const discountPercent = Number(wasm.intorma_bulk_discount_pct(BigInt(safeQty)));
    const net = Number(wasm.intorma_bulk_net_total(BigInt(price), BigInt(safeQty)));
    return {
      discountPercent,
      gross,
      discountAmount: Math.max(0, gross - net),
      net,
      engine: 'blood-wasm',
    };
  }
  const discountPercent =
    safeQty >= 100 ? 18 : safeQty >= 50 ? 12 : safeQty >= 25 ? 8 : safeQty >= 10 ? 5 : 0;
  const discountAmount = Math.round((gross * discountPercent) / 100);
  return {
    discountPercent,
    gross,
    discountAmount,
    net: Math.max(0, gross - discountAmount),
    engine: 'ts-fallback',
  };
}

/** Evaluasi DPI efektif & kelayakan cetak via Blood WASM (paritas `print-preflight.ts`). */
export async function bloodPrintPreflight(input: {
  pixelWidth: number;
  pixelHeight: number;
  targetWidthCm: number;
  targetHeightCm: number;
  usage: 'indoor_a3' | 'outdoor_banner';
}): Promise<{
  effectiveDpi: number;
  gradeCode: 0 | 1 | 2;
  grade: 'BURAM' | 'CUKUP' | 'SIAP_CETAK';
  engine: 'blood-wasm' | 'ts-fallback';
}> {
  const pw = Math.max(1, toSafeInt(input.pixelWidth));
  const ph = Math.max(1, toSafeInt(input.pixelHeight));
  const twX100 = Math.max(50, Math.round((Number(input.targetWidthCm) || 1) * 100));
  const thX100 = Math.max(50, Math.round((Number(input.targetHeightCm) || 1) * 100));
  const isOutdoor = input.usage === 'outdoor_banner';
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_preflight_dpi === 'function' &&
    typeof wasm.intorma_preflight_grade === 'function'
  ) {
    const effectiveDpi = Number(
      wasm.intorma_preflight_dpi(BigInt(pw), BigInt(ph), BigInt(twX100), BigInt(thX100)),
    );
    const rawGrade = Number(
      wasm.intorma_preflight_grade(
        BigInt(pw),
        BigInt(ph),
        BigInt(twX100),
        BigInt(thX100),
        isOutdoor ? 1n : 0n,
      ),
    );
    const gradeCode = (rawGrade === 2 ? 2 : rawGrade === 1 ? 1 : 0) as 0 | 1 | 2;
    return {
      effectiveDpi,
      gradeCode,
      grade: gradeCode === 2 ? 'SIAP_CETAK' : gradeCode === 1 ? 'CUKUP' : 'BURAM',
      engine: 'blood-wasm',
    };
  }
  const dpiX = Math.round((pw * 254) / twX100);
  const dpiY = Math.round((ph * 254) / thX100);
  const effectiveDpi = Math.min(dpiX, dpiY);
  const ideal = isOutdoor ? 100 : 300;
  const minOk = isOutdoor ? 60 : 150;
  const gradeCode: 0 | 1 | 2 = effectiveDpi >= ideal ? 2 : effectiveDpi >= minOk ? 1 : 0;
  return {
    effectiveDpi,
    gradeCode,
    grade: gradeCode === 2 ? 'SIAP_CETAK' : gradeCode === 1 ? 'CUKUP' : 'BURAM',
    engine: 'ts-fallback',
  };
}

/** Ringkasan tier & poin loyalitas pelanggan via Blood WASM (paritas `loyalty-points.ts`). */
export async function bloodLoyaltySummary(totalSpendRupiah: number): Promise<{
  tierCode: 0 | 1 | 2 | 3;
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  pointsEarned: number;
  redeemableRupiah: number;
  engine: 'blood-wasm' | 'ts-fallback';
}> {
  const spend = Math.max(0, toSafeInt(totalSpendRupiah));
  const tierNames = ['Bronze', 'Silver', 'Gold', 'Platinum'] as const;
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_loyalty_tier_code === 'function' &&
    typeof wasm.intorma_loyalty_points === 'function'
  ) {
    const rawTier = Number(wasm.intorma_loyalty_tier_code(BigInt(spend)));
    const tierCode = (rawTier >= 0 && rawTier <= 3 ? rawTier : 0) as 0 | 1 | 2 | 3;
    const pointsEarned = Number(wasm.intorma_loyalty_points(BigInt(spend)));
    return {
      tierCode,
      tier: tierNames[tierCode],
      pointsEarned,
      redeemableRupiah: pointsEarned * 100,
      engine: 'blood-wasm',
    };
  }
  const tierCode: 0 | 1 | 2 | 3 =
    spend >= 10_000_000 ? 3 : spend >= 3_000_000 ? 2 : spend >= 1_000_000 ? 1 : 0;
  const mult = [1.0, 1.2, 1.5, 2.0][tierCode];
  const pointsEarned = Math.round(Math.floor(spend / 10_000) * mult);
  return {
    tierCode,
    tier: tierNames[tierCode],
    pointsEarned,
    redeemableRupiah: pointsEarned * 100,
    engine: 'ts-fallback',
  };
}

/** Yield lembar stiker A3+ (area cetak 31×47 cm) via Blood WASM (paritas `sticker-sheet.ts`). */
export async function bloodStickerSheetA3(
  itemWidthCm: number,
  itemHeightCm: number,
  qty: number,
  gapCm = 0.3,
): Promise<{ perSheet: number; sheetsNeeded: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const iwMm = Math.max(5, Math.round((Number(itemWidthCm) || 0.5) * 10));
  const ihMm = Math.max(5, Math.round((Number(itemHeightCm) || 0.5) * 10));
  const gapMm = Math.max(0, Math.round((Number(gapCm) || 0) * 10));
  const safeQty = Math.max(1, toSafeInt(qty));
  const wasm = await loadBloodWasm();
  if (
    wasm &&
    typeof wasm.intorma_sticker_per_sheet === 'function' &&
    typeof wasm.intorma_sticker_sheets_needed === 'function'
  ) {
    const perSheet = Number(wasm.intorma_sticker_per_sheet(BigInt(iwMm), BigInt(ihMm), BigInt(gapMm)));
    const sheetsNeeded = Number(
      wasm.intorma_sticker_sheets_needed(BigInt(iwMm), BigInt(ihMm), BigInt(gapMm), BigInt(safeQty)),
    );
    return { perSheet, sheetsNeeded, engine: 'blood-wasm' };
  }
  const fit = (w: number, h: number) =>
    Math.max(0, Math.floor((310 + gapMm) / (w + gapMm))) *
    Math.max(0, Math.floor((470 + gapMm) / (h + gapMm)));
  const perSheet = Math.max(fit(iwMm, ihMm), fit(ihMm, iwMm));
  const sheetsNeeded = Math.ceil(safeQty / Math.max(1, perSheet));
  return { perSheet, sheetsNeeded, engine: 'ts-fallback' };
}

/** Harga jual minimal target margin 35% (kelipatan Rp500) via Blood WASM (paritas `margin-check.ts`). */
export async function bloodMarginMinPrice(
  hpp: number,
  sellingPrice?: number,
): Promise<{
  recommendedMinPrice: number;
  statusCode?: 0 | 1 | 2;
  engine: 'blood-wasm' | 'ts-fallback';
}> {
  const cost = Math.max(0, toSafeInt(hpp));
  const hasPrice = sellingPrice != null && Number.isFinite(sellingPrice);
  const price = hasPrice ? Math.max(0, toSafeInt(sellingPrice)) : 0;
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_margin_min_price === 'function') {
    const recommendedMinPrice = Number(wasm.intorma_margin_min_price(BigInt(cost)));
    const statusCode =
      hasPrice && typeof wasm.intorma_margin_status_code === 'function'
        ? (Number(wasm.intorma_margin_status_code(BigInt(cost), BigInt(price))) as 0 | 1 | 2)
        : undefined;
    return { recommendedMinPrice, statusCode, engine: 'blood-wasm' };
  }
  return {
    recommendedMinPrice: cost === 0 ? 0 : Math.ceil((cost / 0.65) / 500) * 500,
    engine: 'ts-fallback',
  };
}

/** Cashback promo musiman (batas min order & cap) via Blood WASM (paritas `cashback-promo.ts`). */
export async function bloodSeasonalCashback(
  amount: number,
  minOrder: number,
  cashbackPercent: number,
  maxCashback: number,
): Promise<{ cashback: number; engine: 'blood-wasm' | 'ts-fallback' }> {
  const amt = Math.max(0, toSafeInt(amount));
  const minOrd = Math.max(0, toSafeInt(minOrder));
  const pct = Math.max(0, toSafeInt(cashbackPercent));
  const cap = Math.max(0, toSafeInt(maxCashback));
  const wasm = await loadBloodWasm();
  if (wasm && typeof wasm.intorma_seasonal_cashback === 'function') {
    return {
      cashback: Number(
        wasm.intorma_seasonal_cashback(BigInt(amt), BigInt(minOrd), BigInt(pct), BigInt(cap)),
      ),
      engine: 'blood-wasm',
    };
  }
  if (amt < minOrd || pct <= 0 || cap <= 0) return { cashback: 0, engine: 'ts-fallback' };
  return {
    cashback: Math.min(cap, Math.round((amt * Math.min(50, pct)) / 100)),
    engine: 'ts-fallback',
  };
}

export async function getBloodWasmDiagnostics(): Promise<{
  loaded: boolean;
  engine: 'blood-wasm' | 'ts-fallback';
  bytes: number;
  exports: string[];
}> {
  const wasm = await loadBloodWasm();
  const filePath = findWasmPath();
  const bytes =
    filePath && fs.existsSync(/*turbopackIgnore: true*/ filePath)
      ? fs.statSync(/*turbopackIgnore: true*/ filePath).size
      : 0;
  const exportsList = wasm
    ? Object.keys(wasm)
        .filter((k) => k.startsWith('intorma_'))
        .sort()
    : [];
  return {
    loaded: Boolean(wasm),
    engine: wasm ? 'blood-wasm' : 'ts-fallback',
    bytes,
    exports: exportsList,
  };
}
