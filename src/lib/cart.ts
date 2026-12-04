/**
 * State keranjang belanja sederhana yang disimpan di localStorage.
 *
 * Semua fungsi di sini murni (tidak menyentuh window) agar mudah diuji;
 * komponen memasok storage dan memilih layanan dari bootstrap.
 */

export interface CartItem {
  serviceId: string;
  qty: number;
}

export const CART_STORAGE_KEY = 'intorma-cart';
export const CART_MAX_QTY = 999;

function clampQty(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(CART_MAX_QTY, Math.max(1, Math.floor(value)));
}

/** Validasi data mentah dari localStorage menjadi daftar item yang aman. */
export function sanitizeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: CartItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const serviceId = typeof record.serviceId === 'string' ? record.serviceId.trim() : '';
    const qty = typeof record.qty === 'number' ? record.qty : Number(record.qty);
    if (!serviceId || seen.has(serviceId)) continue;
    seen.add(serviceId);
    items.push({ serviceId, qty: clampQty(qty) });
  }
  return items;
}

export function loadCart(storage?: Storage | null): CartItem[] {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return [];
  try {
    return sanitizeCart(JSON.parse(target.getItem(CART_STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
}

export function saveCart(items: readonly CartItem[], storage?: Storage | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage penuh atau ditolak mode privat; abaikan agar UI tetap jalan.
  }
}

/** Tambah layanan; jika sudah ada, jumlahnya ditambahkan (dibatasi CART_MAX_QTY). */
export function addCartItem(
  items: readonly CartItem[],
  serviceId: string,
  qty = 1,
): CartItem[] {
  const id = serviceId.trim();
  if (!id) return [...items];
  const addQty = clampQty(qty);
  const existing = items.find((item) => item.serviceId === id);
  if (existing) {
    return items.map((item) =>
      item.serviceId === id ? { ...item, qty: Math.min(CART_MAX_QTY, item.qty + addQty) } : item,
    );
  }
  return [...items, { serviceId: id, qty: addQty }];
}

/** Ubah jumlah; nilai di bawah 1 menghapus item dari keranjang. */
export function updateCartQty(
  items: readonly CartItem[],
  serviceId: string,
  qty: number,
): CartItem[] {
  if (qty < 1) return items.filter((item) => item.serviceId !== serviceId);
  return items.map((item) =>
    item.serviceId === serviceId ? { ...item, qty: clampQty(qty) } : item,
  );
}

export function removeCartItem(items: readonly CartItem[], serviceId: string): CartItem[] {
  return items.filter((item) => item.serviceId !== serviceId);
}

/** Jumlah baris keranjang (layanan unik). */
export function cartItemCount(items: readonly CartItem[]): number {
  return items.length;
}

/** Total pcs seluruh layanan, dipakai untuk badge header. */
export function cartTotalQty(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}
