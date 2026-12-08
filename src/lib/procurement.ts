import { normalizeWA } from './format';
import { isLowInventory } from './inventory';
import type {
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  RestockSuggestion,
  Supplier,
} from './types';

export const PURCHASE_ORDER_STATUSES = [
  { value: 'draft', label: 'Draft', description: 'Masih dapat diubah dan belum dipesan.' },
  { value: 'dipesan', label: 'Dipesan', description: 'Sudah dikirim ke pemasok dan menunggu barang.' },
  { value: 'diterima', label: 'Diterima', description: 'Barang sudah masuk dan stok bertambah.' },
  { value: 'dibatalkan', label: 'Dibatalkan', description: 'Tidak lagi diproses.' },
] as const satisfies ReadonlyArray<{
  value: PurchaseOrderStatus;
  label: string;
  description: string;
}>;

export function isPurchaseOrderStatus(value: unknown): value is PurchaseOrderStatus {
  return PURCHASE_ORDER_STATUSES.some((status) => status.value === value);
}

export function purchaseOrderStatusLabel(status: PurchaseOrderStatus): string {
  return PURCHASE_ORDER_STATUSES.find((item) => item.value === status)?.label ?? status;
}

export interface SupplierInput {
  name: unknown;
  contact_name?: unknown;
  wa?: unknown;
  email?: unknown;
  address?: unknown;
  lead_days?: unknown;
  materials?: unknown;
  shop_url?: unknown;
  notes?: unknown;
}

export interface SupplierValues {
  name: string;
  contact_name: string;
  wa: string;
  email: string;
  address: string;
  lead_days: number;
  materials: string;
  shop_url: string;
  notes: string;
}

export function normalizeSupplierInput(input: SupplierInput): SupplierValues {
  const rawWa = String(input.wa ?? '').trim();
  const lead = Number(input.lead_days ?? 0);
  return {
    name: String(input.name ?? '').trim(),
    contact_name: String(input.contact_name ?? '').trim(),
    wa: rawWa ? normalizeWA(rawWa) || rawWa.replace(/\D/g, '') : '',
    email: String(input.email ?? '').trim().toLowerCase(),
    address: String(input.address ?? '').trim(),
    lead_days: Number.isFinite(lead) ? Math.round(lead) : 0,
    materials: String(input.materials ?? '').trim(),
    shop_url: String(input.shop_url ?? '').trim(),
    notes: String(input.notes ?? '').trim(),
  };
}

export function validateSupplierInput(input: SupplierInput): string | null {
  const values = normalizeSupplierInput(input);
  if (!values.name) return 'Nama pemasok wajib diisi.';
  if (values.name.length > 100) return 'Nama pemasok maksimal 100 karakter.';
  if (values.contact_name.length > 100) return 'Nama kontak maksimal 100 karakter.';
  if (values.wa && !normalizeWA(values.wa)) return 'Nomor WhatsApp pemasok tidak valid.';
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    return 'Alamat email pemasok tidak valid.';
  }
  if (values.email.length > 160) return 'Email pemasok maksimal 160 karakter.';
  if (values.address.length > 240) return 'Alamat pemasok maksimal 240 karakter.';
  if (values.materials.length > 160) return 'Daftar bahan maksimal 160 karakter.';
  if (values.shop_url) {
    try {
      const url = new URL(values.shop_url);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Link toko harus http(s).';
    } catch {
      return 'Link toko online tidak valid.';
    }
  }
  if (values.notes.length > 300) return 'Catatan pemasok maksimal 300 karakter.';
  if (!Number.isInteger(values.lead_days) || values.lead_days < 0 || values.lead_days > 90) {
    return 'Estimasi hari kirim harus 0 sampai 90 hari.';
  }
  return null;
}

/** Stok aktif yang butuh dibeli, sudah memperhitungkan pesanan pembelian yang masih berjalan. */
export function buildRestockPlan(
  items: InventoryItem[],
  incoming: Array<{ item_id: string; quantity: number }> = [],
): RestockSuggestion[] {
  const incomingByItem = new Map<string, number>();
  for (const line of incoming) {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) continue;
    incomingByItem.set(line.item_id, (incomingByItem.get(line.item_id) ?? 0) + line.quantity);
  }

  return items
    .filter((item) => item.active && isLowInventory(item))
    .map((item) => {
      const target = roundQuantity(item.minimum_quantity * 2);
      const onOrder = roundQuantity(incomingByItem.get(item.id) ?? 0);
      const available = item.quantity + onOrder;
      const suggested = roundQuantity(target - available);
      // PO berjalan yang sudah menutup batas minimum tidak perlu dibuatkan PO baru.
      if (onOrder > 0 && available >= item.minimum_quantity) return null;
      return {
        item,
        target_quantity: target,
        incoming_quantity: onOrder,
        suggested_quantity: suggested,
        urgency: item.quantity <= 0 ? ('kritis' as const) : ('menipis' as const),
      };
    })
    .flatMap((entry) => (entry ? [entry] : []))
    .filter((entry) => entry.suggested_quantity > 0)
    .sort((a, b) => {
      if (a.urgency !== b.urgency) return a.urgency === 'kritis' ? -1 : 1;
      const ratioA = (a.item.quantity + a.incoming_quantity) / Math.max(a.item.minimum_quantity, 1);
      const ratioB = (b.item.quantity + b.incoming_quantity) / Math.max(b.item.minimum_quantity, 1);
      return ratioA - ratioB || a.item.name.localeCompare(b.item.name, 'id');
    });
}

/** Sisa barang yang belum diterima pada satu baris PO. */
export function remainingPurchaseOrderQuantity(line: Pick<PurchaseOrderLine, 'quantity'> & { received_quantity?: number }): number {
  return roundQuantity(Math.max(line.quantity - (Number(line.received_quantity) || 0), 0));
}

export interface PurchaseOrderProgress {
  ordered: number;
  received: number;
  remaining: number;
  lines_total: number;
  lines_complete: number;
  percent: number;
  complete: boolean;
  partial: boolean;
}

export function purchaseOrderProgress(order: Pick<PurchaseOrder, 'lines'>): PurchaseOrderProgress {
  const ordered = roundQuantity(order.lines.reduce((sum, line) => sum + Math.max(line.quantity, 0), 0));
  const received = roundQuantity(order.lines.reduce(
    (sum, line) => sum + Math.min(Math.max(Number(line.received_quantity) || 0, 0), Math.max(line.quantity, 0)),
    0,
  ));
  const remaining = roundQuantity(Math.max(ordered - received, 0));
  const lineRatios = order.lines.map((line) => {
    const quantity = Math.max(Number(line.quantity) || 0, 0);
    if (quantity <= 0) return 1;
    return Math.min(Math.max(Number(line.received_quantity) || 0, 0) / quantity, 1);
  });
  return {
    ordered,
    received,
    remaining,
    lines_total: order.lines.length,
    lines_complete: order.lines.filter((line) => remainingPurchaseOrderQuantity(line) <= 0).length,
    percent: lineRatios.length
      ? Math.min(100, Math.round((lineRatios.reduce((sum, ratio) => sum + ratio, 0) / lineRatios.length) * 100))
      : 0,
    complete: ordered > 0 && remaining === 0,
    partial: received > 0 && remaining > 0,
  };
}

/** Selisih hari kalender lokal untuk perkiraan tiba yang sudah lewat pada PO berjalan. */
export function purchaseOrderOverdueDays(
  order: Pick<PurchaseOrder, 'status' | 'expected_at'>,
  now = new Date(),
): number | null {
  if (order.status !== 'dipesan' || !order.expected_at) return null;
  const expected = dateKey(order.expected_at);
  const today = dateKey(now);
  if (!expected || !today || today <= expected) return null;
  const expectedDate = new Date(`${expected}T00:00:00`);
  const currentDate = new Date(`${today}T00:00:00`);
  if (!Number.isFinite(expectedDate.getTime()) || !Number.isFinite(currentDate.getTime())) return null;
  return Math.max(1, Math.round((currentDate.getTime() - expectedDate.getTime()) / 86_400_000));
}

export interface SupplierPerformance {
  supplier: Supplier;
  po_total: number;
  completed_orders: number;
  open_orders: number;
  overdue_orders: number;
  cancelled_orders: number;
  open_value: number;
  received_value: number;
  scheduled_orders: number;
  on_time_orders: number;
  on_time_percent: number | null;
  lead_time_orders: number;
  avg_lead_days: number | null;
  last_order_at: string | null;
  last_received_at: string | null;
}

export interface SupplierPerformanceSummary {
  suppliers: number;
  active_suppliers: number;
  completed_orders: number;
  open_orders: number;
  overdue_orders: number;
  open_value: number;
  received_value: number;
  scheduled_orders: number;
  on_time_orders: number;
  on_time_percent: number | null;
  lead_time_orders: number;
  avg_lead_days: number | null;
}

function dateKey(value: string | Date): string | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function leadTimeDays(createdAt: string, receivedAt: string): number | null {
  const created = new Date(createdAt).getTime();
  const received = new Date(receivedAt).getTime();
  if (!Number.isFinite(created) || !Number.isFinite(received) || received < created) return null;
  return Math.round(((received - created) / 86_400_000) * 10) / 10;
}

/** Ringkasan keandalan pemasok: ketepatan waktu, lead time aktual, dan nilai yang sudah masuk stok. */
export function buildSupplierPerformance(
  suppliers: readonly Supplier[],
  orders: readonly PurchaseOrder[],
  now = new Date(),
): SupplierPerformance[] {
  return suppliers.map((supplier) => {
    const supplierOrders = orders.filter((order) => order.supplier_id === supplier.id);
    const completed = supplierOrders.filter((order) => order.status === 'diterima');
    const open = supplierOrders.filter((order) => order.status === 'draft' || order.status === 'dipesan');
    const cancelled = supplierOrders.filter((order) => order.status === 'dibatalkan');

    let scheduledOrders = 0;
    let onTimeOrders = 0;
    let leadTimeOrders = 0;
    let leadTimeTotal = 0;
    let lastOrderAt: string | null = null;
    let lastReceivedAt: string | null = null;

    for (const order of supplierOrders) {
      if (!lastOrderAt || new Date(order.created_at).getTime() > new Date(lastOrderAt).getTime()) {
        lastOrderAt = order.created_at;
      }
      if (order.received_at && (!lastReceivedAt || new Date(order.received_at).getTime() > new Date(lastReceivedAt).getTime())) {
        lastReceivedAt = order.received_at;
      }
    }

    for (const order of completed) {
      if (order.received_at) {
        const lead = leadTimeDays(order.created_at, order.received_at);
        if (lead != null) {
          leadTimeOrders += 1;
          leadTimeTotal += lead;
        }
        const receivedKey = dateKey(order.received_at);
        if (order.expected_at && receivedKey) {
          scheduledOrders += 1;
          if (receivedKey <= order.expected_at) onTimeOrders += 1;
        }
      }
    }

    return {
      supplier,
      po_total: supplierOrders.length,
      completed_orders: completed.length,
      open_orders: open.length,
      overdue_orders: open.filter((order) => purchaseOrderOverdueDays(order, now) != null).length,
      cancelled_orders: cancelled.length,
      open_value: open.reduce((sum, order) => sum + Math.max(Number(order.total) || 0, 0), 0),
      received_value: supplierOrders.reduce((sum, order) => sum + calculateReceivedPurchaseOrderTotal(order.lines), 0),
      scheduled_orders: scheduledOrders,
      on_time_orders: onTimeOrders,
      on_time_percent: scheduledOrders > 0 ? Math.round((onTimeOrders / scheduledOrders) * 100) : null,
      lead_time_orders: leadTimeOrders,
      avg_lead_days: leadTimeOrders > 0 ? Math.round((leadTimeTotal / leadTimeOrders) * 10) / 10 : null,
      last_order_at: lastOrderAt,
      last_received_at: lastReceivedAt,
    };
  });
}

export function summarizeSupplierPerformance(entries: readonly SupplierPerformance[]): SupplierPerformanceSummary {
  let completedOrders = 0;
  let openOrders = 0;
  let overdueOrders = 0;
  let openValue = 0;
  let receivedValue = 0;
  let scheduledOrders = 0;
  let onTimeOrders = 0;
  let leadTimeOrders = 0;
  let leadTimeTotal = 0;

  for (const entry of entries) {
    completedOrders += entry.completed_orders;
    openOrders += entry.open_orders;
    overdueOrders += entry.overdue_orders;
    openValue += entry.open_value;
    receivedValue += entry.received_value;
    scheduledOrders += entry.scheduled_orders;
    onTimeOrders += entry.on_time_orders;
    leadTimeOrders += entry.lead_time_orders;
    leadTimeTotal += (entry.avg_lead_days ?? 0) * entry.lead_time_orders;
  }

  return {
    suppliers: entries.length,
    active_suppliers: entries.filter((entry) => entry.supplier.active).length,
    completed_orders: completedOrders,
    open_orders: openOrders,
    overdue_orders: overdueOrders,
    open_value: openValue,
    received_value: receivedValue,
    scheduled_orders: scheduledOrders,
    on_time_orders: onTimeOrders,
    on_time_percent: scheduledOrders > 0 ? Math.round((onTimeOrders / scheduledOrders) * 100) : null,
    lead_time_orders: leadTimeOrders,
    avg_lead_days: leadTimeOrders > 0 ? Math.round((leadTimeTotal / leadTimeOrders) * 10) / 10 : null,
  };
}

/** Baris dari PO draft/dipesan yang masih memiliki sisa dianggap sedang dalam rencana. */
export function collectIncomingPurchaseOrderLines(
  orders: PurchaseOrder[],
): Array<{ item_id: string; quantity: number }> {
  return orders
    .filter((order) => order.status === 'draft' || order.status === 'dipesan')
    .flatMap((order) => order.lines.flatMap((line) => {
      const quantity = remainingPurchaseOrderQuantity(line);
      return quantity > 0 ? [{ item_id: line.item_id, quantity }] : [];
    }));
}

export interface PurchaseOrderReceipt {
  item_id: string;
  quantity: number;
}

/** Validasi form penerimaan. Tanpa input, seluruh sisa PO diterima sekaligus. */
export function normalizePurchaseOrderReceipts(
  order: Pick<PurchaseOrder, 'lines'>,
  raw: unknown,
): { receipts: PurchaseOrderReceipt[]; error: string | null } {
  const remaining = new Map(order.lines.map((line) => [line.item_id, {
    name: line.item_name,
    quantity: remainingPurchaseOrderQuantity(line),
  }]));

  if (raw === undefined || raw === null) {
    const receipts = [...remaining.entries()]
      .filter(([, info]) => info.quantity > 0)
      .map(([itemId, info]) => ({ item_id: itemId, quantity: info.quantity }));
    return receipts.length > 0
      ? { receipts, error: null }
      : { receipts: [], error: 'Semua barang pada PO ini sudah diterima.' };
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { receipts: [], error: 'Isi minimal satu jumlah penerimaan barang.' };
  }

  const seen = new Set<string>();
  const receipts: PurchaseOrderReceipt[] = [];
  for (const value of raw) {
    if (!value || typeof value !== 'object') return { receipts: [], error: 'Baris penerimaan tidak valid.' };
    const row = value as Record<string, unknown>;
    const itemId = String(row.item_id ?? '').trim();
    const line = remaining.get(itemId);
    if (!line) return { receipts: [], error: 'Ada bahan yang tidak termasuk dalam PO ini.' };
    if (seen.has(itemId)) return { receipts: [], error: `Bahan ${line.name} muncul lebih dari sekali.` };
    seen.add(itemId);

    const quantity = roundQuantity(Number(row.quantity));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { receipts: [], error: `Jumlah diterima ${line.name} harus lebih dari nol.` };
    }
    if (quantity > line.quantity) {
      return { receipts: [], error: `Jumlah diterima ${line.name} melebihi sisa PO (${line.quantity}).` };
    }
    receipts.push({ item_id: itemId, quantity });
  }

  return receipts.length > 0
    ? { receipts, error: null }
    : { receipts: [], error: 'Isi minimal satu jumlah penerimaan barang.' };
}

export function calculatePurchaseOrderTotal(lines: Array<Pick<PurchaseOrderLine, 'quantity' | 'unit_cost'>>): number {
  return lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unit_cost), 0);
}

export function calculateReceivedPurchaseOrderTotal(
  lines: Array<Pick<PurchaseOrderLine, 'received_quantity' | 'unit_cost'>>,
): number {
  return lines.reduce(
    (sum, line) => sum + Math.round(Math.min(Math.max(Number(line.received_quantity) || 0, 0), 1_000_000_000) * line.unit_cost),
    0,
  );
}

export function roundQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function normalizePurchaseOrderLines(
  raw: unknown,
  items: InventoryItem[],
): { lines: PurchaseOrderLine[]; error: string | null } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { lines: [], error: 'Tambahkan minimal satu bahan untuk dipesan.' };
  }
  if (raw.length > 30) return { lines: [], error: 'Satu PO maksimal berisi 30 baris bahan.' };

  const byId = new Map(items.filter((item) => item.active).map((item) => [item.id, item]));
  const seen = new Set<string>();
  const lines: PurchaseOrderLine[] = [];

  for (const value of raw) {
    if (!value || typeof value !== 'object') return { lines: [], error: 'Baris bahan tidak valid.' };
    const row = value as Record<string, unknown>;
    const itemId = String(row.item_id ?? '').trim();
    const item = byId.get(itemId);
    if (!item) return { lines: [], error: 'Ada bahan yang tidak aktif atau tidak ditemukan.' };
    if (seen.has(itemId)) return { lines: [], error: `Bahan ${item.name} muncul lebih dari sekali.` };
    seen.add(itemId);

    const quantity = roundQuantity(Number(row.quantity));
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
      return { lines: [], error: `Jumlah ${item.name} harus lebih dari nol.` };
    }
    const unitCost = Number(row.unit_cost ?? 0);
    if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1_000_000_000_000) {
      return { lines: [], error: `Harga satuan ${item.name} tidak valid.` };
    }

    lines.push({
      item_id: item.id,
      item_name: item.name,
      unit: item.unit,
      quantity,
      received_quantity: 0,
      unit_cost: Math.round(unitCost),
    });
  }

  return { lines, error: null };
}

export function validatePurchaseOrderInput(input: {
  supplier_id: unknown;
  expected_at: unknown;
  note: unknown;
}): string | null {
  const supplierId = String(input.supplier_id ?? '').trim();
  if (!supplierId) return 'Pilih pemasok untuk pesanan pembelian ini.';
  const note = String(input.note ?? '').trim();
  if (note.length > 300) return 'Catatan PO maksimal 300 karakter.';
  const expected = String(input.expected_at ?? '').trim();
  if (expected) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expected)) return 'Tanggal perkiraan tiba tidak valid.';
    const parsed = new Date(`${expected}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== expected) {
      return 'Tanggal perkiraan tiba tidak valid.';
    }
  }
  return null;
}

export function supplierInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
}

export function knownUnitCosts(orders: PurchaseOrder[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const order of orders) {
    for (const line of order.lines) {
      if (line.unit_cost > 0 && result[line.item_id] === undefined) result[line.item_id] = line.unit_cost;
    }
  }
  return result;
}

export function supplierLabel(supplier: Pick<Supplier, 'name'>): string {
  return supplier.name;
}
