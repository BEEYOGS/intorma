/**
 * Serah terima (pengambilan) bertahap.
 *
 * Satu pesanan bisa berisi beberapa item (mis. 100 undangan), dan pelanggan
 * kadang mengambil sebagian dulu. Modul ini murni: server menegakkan aturan,
 * UI memakai fungsi yang sama untuk pratinjau, dan tes mengunci keduanya.
 *
 * Aturan:
 * - `handed` tidak pernah negatif dan tidak pernah melebihi total item.
 * - Setiap penyerahan wajib > 0 dan punya aktor + waktu.
 * - Riwayat tidak pernah hilang; entri baru selalu ditambahkan di depan.
 */

export interface PickupEntry {
  qty: number;
  at: string;
  by: string;
  note: string;
}

export interface PickupRecord {
  handed: number;
  history: PickupEntry[];
}

export const PICKUP_NOTE_MAX = 300;

export function emptyPickup(): PickupRecord {
  return { handed: 0, history: [] };
}

function toPositiveInt(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function cleanNote(value: unknown): string {
  return String(value ?? '').trim().slice(0, PICKUP_NOTE_MAX);
}

/** Normalisasi data lama/rusak tanpa melempar. */
export function normalizePickup(raw: unknown): PickupRecord {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const historyRaw = Array.isArray(source.history) ? source.history : [];
  const history: PickupEntry[] = [];
  for (const item of historyRaw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const qty = toPositiveInt(entry.qty);
    if (qty === 0) continue;
    history.push({
      qty,
      at: String(entry.at ?? ''),
      by: String(entry.by ?? ''),
      note: cleanNote(entry.note),
    });
  }
  const summed = history.reduce((total, entry) => total + entry.qty, 0);
  const handed = Math.max(toPositiveInt(source.handed), summed);
  return { handed, history };
}

/** Sisa item yang belum diserahkan (tidak pernah negatif). */
export function remainingPickup(pickup: PickupRecord | null | undefined, totalQty: number | null | undefined): number {
  const total = Math.max(0, Math.floor(Number(totalQty) || 0));
  const handed = normalizePickup(pickup).handed;
  return Math.max(0, total - handed);
}

/** Status ringkas untuk badge. */
export function pickupStatus(pickup: PickupRecord | null | undefined, totalQty: number | null | undefined): 'belum' | 'sebagian' | 'lengkap' {
  const total = Math.max(0, Math.floor(Number(totalQty) || 0));
  const handed = normalizePickup(pickup).handed;
  if (handed <= 0) return 'belum';
  if (total > 0 && handed >= total) return 'lengkap';
  return 'sebagian';
}

/** Pesan kesalahan bila penyerahan tidak boleh dilakukan. */
export function pickupError(
  pickup: PickupRecord | null | undefined,
  qty: unknown,
  totalQty: number | null | undefined,
  actor: string,
): string | null {
  const add = Math.floor(Number(qty));
  if (!Number.isFinite(add) || add <= 0) return 'Jumlah yang diserahkan harus lebih dari 0.';
  if (!String(actor ?? '').trim()) return 'Petugas penyerahan wajib diketahui.';
  const total = Math.max(0, Math.floor(Number(totalQty) || 0));
  const remaining = remainingPickup(pickup, total);
  if (remaining === 0) return 'Semua item pesanan ini sudah diserahkan.';
  if (add > remaining) return `Jumlah melebihi sisa: hanya ${remaining} item yang belum diserahkan.`;
  return null;
}

/**
 * Tambahkan penyerahan baru. Mengembalikan record baru atau pesan kesalahan.
 * Tidak pernah memutasi input.
 */
export function applyPickup(
  pickup: PickupRecord | null | undefined,
  qty: unknown,
  totalQty: number | null | undefined,
  actor: string,
  note: unknown,
  at = new Date().toISOString(),
): PickupRecord | string {
  const error = pickupError(pickup, qty, totalQty, actor);
  if (error) return error;
  const current = normalizePickup(pickup);
  const entry: PickupEntry = {
    qty: Math.floor(Number(qty)),
    at,
    by: String(actor).trim(),
    note: cleanNote(note),
  };
  return { handed: current.handed + entry.qty, history: [entry, ...current.history] };
}
