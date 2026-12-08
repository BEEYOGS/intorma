import { isValidCode, normalizeCode } from './format';
import type { InventoryItem, InventoryMovementType } from './types';

export const INVENTORY_CATEGORIES = [
  { value: 'media', label: 'Media & bahan cetak' },
  { value: 'ink', label: 'Tinta' },
  { value: 'paper', label: 'Kertas' },
  { value: 'finishing', label: 'Finishing' },
  { value: 'other', label: 'Lainnya' },
] as const;

export function isLowInventory(item: Pick<InventoryItem, 'quantity' | 'minimum_quantity'>): boolean {
  return item.minimum_quantity > 0 && item.quantity <= item.minimum_quantity;
}

export function calculateInventoryBalance(
  current: number,
  type: InventoryMovementType,
  quantity: number,
): { previous: number; next: number } | null {
  if (!Number.isFinite(current) || current < 0 || !Number.isFinite(quantity) || quantity <= 0) {
    return null;
  }
  const next = current + (type === 'in' ? quantity : -quantity);
  if (next < 0 || !Number.isFinite(next)) return null;
  return { previous: current, next };
}

export function validateInventoryOrderReference(
  type: InventoryMovementType,
  value: unknown,
): { orderCode: string | null; error: string | null } {
  if (value === undefined || value === null || value === '') {
    return { orderCode: null, error: null };
  }
  if (type !== 'out') {
    return { orderCode: null, error: 'Pesanan hanya dapat ditautkan ke transaksi stok keluar.' };
  }
  if (typeof value !== 'string' || !isValidCode(value)) {
    return { orderCode: null, error: 'Kode pesanan terkait tidak valid.' };
  }
  return { orderCode: normalizeCode(value), error: null };
}

export function validateInventoryItemInput(input: {
  name: unknown;
  category: unknown;
  unit: unknown;
  minimum_quantity: unknown;
}): string | null {
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100) {
    return 'Nama bahan wajib diisi (maksimal 100 karakter).';
  }
  if (!INVENTORY_CATEGORIES.some((category) => category.value === input.category)) {
    return 'Kategori bahan tidak valid.';
  }
  if (typeof input.unit !== 'string' || !input.unit.trim() || input.unit.trim().length > 20) {
    return 'Satuan wajib diisi (maksimal 20 karakter).';
  }
  const minimum = Number(input.minimum_quantity);
  if (!Number.isFinite(minimum) || minimum < 0 || minimum > 1_000_000_000) {
    return 'Batas stok minimum harus berupa angka nol atau lebih.';
  }
  return null;
}
