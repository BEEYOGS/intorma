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
