import type { QuoteSelection } from './types';

/**
 * Draf pesanan disimpan di perangkat supaya brief panjang tidak hilang saat
 * tab ter-refresh atau browser ditutup. Bentuk data divalidasi ulang saat
 * dibaca karena localStorage bisa berisi apa saja.
 */

export const ORDER_DRAFT_KEY = 'intorma-order-draft';
export const ORDER_DRAFT_VERSION = 1;
/** Draf lebih tua dari seminggu dianggap basi (harga & jadwal bisa berubah). */
export const ORDER_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface OrderDraft {
  version: typeof ORDER_DRAFT_VERSION;
  savedAt: number;
  serviceId: string;
  qty: string;
  widthCm: string;
  heightCm: string;
  selected: QuoteSelection;
  brief: string;
  fileLink: string;
  fileName: string;
  name: string;
  wa: string;
  deadlineDate: string;
  deadlineTime: string;
  designAck: boolean;
}

export type OrderDraftInput = Omit<OrderDraft, 'version' | 'savedAt'>;

const TEXT_LIMIT = 4000;

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, TEXT_LIMIT) : fallback;
}

function sanitizeSelection(value: unknown): QuoteSelection {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: QuoteSelection = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (Array.isArray(raw)) {
      out[key] = raw.filter((item): item is string => typeof item === 'string');
    } else if (typeof raw === 'string') {
      out[key] = raw;
    }
  }
  return out;
}

/** Kembalikan draf yang valid, atau null kalau bentuknya rusak/kedaluwarsa. */
export function sanitizeOrderDraft(raw: unknown, now: number = Date.now()): OrderDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (data.version !== ORDER_DRAFT_VERSION) return null;
  const savedAt = typeof data.savedAt === 'number' && Number.isFinite(data.savedAt) ? data.savedAt : 0;
  if (!savedAt || now - savedAt > ORDER_DRAFT_TTL_MS) return null;
  const serviceId = str(data.serviceId).trim();
  if (!serviceId) return null;
  return {
    version: ORDER_DRAFT_VERSION,
    savedAt,
    serviceId,
    qty: str(data.qty, '1') || '1',
    widthCm: str(data.widthCm, '300') || '300',
    heightCm: str(data.heightCm, '100') || '100',
    selected: sanitizeSelection(data.selected),
    brief: str(data.brief),
    fileLink: str(data.fileLink),
    fileName: str(data.fileName),
    name: str(data.name),
    wa: str(data.wa),
    deadlineDate: str(data.deadlineDate),
    deadlineTime: str(data.deadlineTime, '17:00') || '17:00',
    designAck: data.designAck === true,
  };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadOrderDraft(
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now(),
): OrderDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ORDER_DRAFT_KEY);
    if (!raw) return null;
    return sanitizeOrderDraft(JSON.parse(raw), now);
  } catch {
    return null;
  }
}

export function saveOrderDraft(
  draft: OrderDraftInput,
  storage: StorageLike | null = defaultStorage(),
  now: number = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const payload: OrderDraft = {
      ...draft,
      version: ORDER_DRAFT_VERSION,
      savedAt: now,
    };
    storage.setItem(ORDER_DRAFT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearOrderDraft(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ORDER_DRAFT_KEY);
  } catch {
    // Private mode / storage penuh: draf memang tidak bisa ditulis.
  }
}

/** Draf dianggap berarti hanya jika pengguna sudah mengisi sesuatu. */
export function isOrderDraftMeaningful(draft: Partial<OrderDraftInput>): boolean {
  return Boolean(
    draft.brief?.trim() ||
      draft.fileLink?.trim() ||
      draft.fileName?.trim() ||
      draft.name?.trim() ||
      draft.wa?.trim(),
  );
}

/** Label relatif singkat untuk indikator 'tersimpan x menit lalu'. */
export function formatDraftAge(savedAt: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - savedAt);
  if (diff < 60_000) return 'baru saja';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}
