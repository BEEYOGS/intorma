import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Boxes,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Pencil,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Truck,
  X,
  XCircle,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { DatePicker } from '../../components/ui/DatePicker';
import { useToast } from '../../components/ui/Toast';
import { useAdminData } from './useAdminData';
import { api, type PurchaseOrderPayload, type PurchaseOrderReceiptPayload, type SupplierPayload } from '../../lib/api';
import { formatQty, rupiah, tanggal, waHref } from '../../lib/format';
import { INVENTORY_CATEGORIES } from '../../lib/inventory';
import {
  buildRestockPlan,
  calculatePurchaseOrderTotal,
  calculateReceivedPurchaseOrderTotal,
  collectIncomingPurchaseOrderLines,
  buildSupplierPerformance,
  knownUnitCosts,
  normalizePurchaseOrderReceipts,
  purchaseOrderProgress,
  purchaseOrderStatusLabel,
  remainingPurchaseOrderQuantity,
  supplierInitials,
} from '../../lib/procurement';
import type {
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  RestockSuggestion,
  Supplier,
} from '../../lib/types';

type ProcurementTab = 'orders' | 'restock' | 'suppliers';
type OrderFilter = 'semua' | PurchaseOrderStatus;
type SupplierFilter = 'aktif' | 'arsip' | 'semua';

interface PrefillLine {
  item_id: string;
  quantity: number;
  unit_cost: number;
}

type PendingAction =
  | { kind: 'cancel-order'; order: PurchaseOrder }
  | { kind: 'archive-supplier'; supplier: Supplier };

const CATEGORY_LABELS = Object.fromEntries(
  INVENTORY_CATEGORIES.map((category) => [category.value, category.label]),
) as Record<string, string>;

const PO_STATUS_CLASS: Record<PurchaseOrderStatus, string> = {
  draft: 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]',
  dipesan: 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ',
  diterima: 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
  dibatalkan: 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
};

function formatQtyUnit(value: number, unit: string) {
  return `${formatQty(value)} ${unit}`;
}

function orderReceiptHint(order: PurchaseOrder): string | null {
  const progress = purchaseOrderProgress(order);
  if (progress.partial) return `${progress.lines_complete}/${progress.lines_total} baris sudah diterima`;
  return null;
}

function supplierPayload(supplier: Supplier): SupplierPayload {
  return {
    name: supplier.name,
    contact_name: supplier.contact_name,
    wa: supplier.wa,
    email: supplier.email,
    address: supplier.address,
    lead_days: supplier.lead_days,
    materials: supplier.materials,
    shop_url: supplier.shop_url,
    notes: supplier.notes,
  };
}

function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function DialogFrame({
  open,
  onClose,
  title,
  eyebrow,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)] sm:rounded-lg ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-5 py-4">
          <div className="min-w-0">
            {eyebrow && <p className="font-mono text-xs text-[var(--v2-text-muted)]">{eyebrow}</p>}
            <h2 className="mt-0.5 truncate font-display text-lg font-semibold text-[var(--v2-text-base)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${title}`}
            className="shrink-0 rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

interface PurchaseOrderDialogProps {
  open: boolean;
  suppliers: Supplier[];
  items: InventoryItem[];
  latestCosts: Record<string, number>;
  order: PurchaseOrder | null;
  prefill: PrefillLine | null;
  onClose: () => void;
  onSaved: (order: PurchaseOrder) => void;
}

function PurchaseOrderDialog({
  open,
  suppliers,
  items,
  latestCosts,
  order,
  prefill,
  onClose,
  onSaved,
}: PurchaseOrderDialogProps) {
  const { showToast } = useToast();
  const [supplierId, setSupplierId] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Array<{ item_id: string; quantity: string; unit_cost: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSupplierId(order?.supplier_id ?? '');
    setExpectedAt(order?.expected_at ?? '');
    setNote(order?.note ?? '');
    setLines(
      order
        ? order.lines.map((line) => ({
            item_id: line.item_id,
            quantity: String(line.quantity),
            unit_cost: String(line.unit_cost),
          }))
        : [{
            item_id: prefill?.item_id ?? '',
            quantity: String(prefill?.quantity ?? 1),
            unit_cost: prefill?.unit_cost ? String(prefill.unit_cost) : '',
          }],
    );
    setError('');
    setSaving(false);
  }, [open, order, prefill]);

  const activeSuppliers = useMemo(() => suppliers.filter((supplier) => supplier.active), [suppliers]);
  const activeItems = useMemo(() => items.filter((item) => item.active), [items]);
  const total = useMemo(
    () => calculatePurchaseOrderTotal(lines
      .filter((line) => line.item_id)
      .map((line) => ({ quantity: Number(line.quantity) || 0, unit_cost: Number(line.unit_cost) || 0 }))),
    [lines],
  );

  const selectSupplier = (value: string) => {
    setSupplierId(value);
    const supplier = suppliers.find((entry) => entry.id === value);
    if (supplier && supplier.lead_days > 0) setExpectedAt(addDaysIso(supplier.lead_days));
  };

  const selectItem = (index: number, itemId: string) => {
    setLines((prev) => prev.map((line, lineIndex) => {
      if (lineIndex !== index) return line;
      const cost = line.unit_cost || (latestCosts[itemId] ? String(latestCosts[itemId]) : '');
      return { ...line, item_id: itemId, unit_cost: cost };
    }));
  };

  const updateLine = (index: number, patch: Partial<{ quantity: string; unit_cost: string }>) => {
    setLines((prev) => prev.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const filledLines = lines.filter((line) => line.item_id);
    if (!supplierId) {
      setError('Pilih pemasok terlebih dahulu.');
      return;
    }
    if (filledLines.length === 0) {
      setError('Tambahkan minimal satu bahan untuk dipesan.');
      return;
    }
    const payload: PurchaseOrderPayload = {
      supplier_id: supplierId,
      expected_at: expectedAt || null,
      note: note.trim(),
      lines: filledLines.map((line) => ({
        item_id: line.item_id,
        quantity: Number(line.quantity),
        unit_cost: Number(line.unit_cost) || 0,
      })),
    };
    setSaving(true);
    try {
      const response = order
        ? await api.adminUpdatePurchaseOrder(order.id, payload)
        : await api.adminCreatePurchaseOrder(payload);
      showToast(order ? 'PO berhasil diperbarui.' : `PO ${response.purchaseOrder.code} dibuat sebagai draft.`, 'success');
      onSaved(response.purchaseOrder);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pesanan pembelian.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      title={order ? `Ubah ${order.code}` : 'Buat pesanan pembelian'}
      eyebrow={order ? 'Draft pengadaan' : 'Pengadaan baru'}
      wide
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="po-supplier" label="Pemasok" required>
            <Select
              id="po-supplier"
              value={supplierId}
              onValueChange={selectSupplier}
              options={[
                { value: '', label: 'Pilih pemasok...' },
                ...activeSuppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })),
              ]}
            />
          </FormField>
          <FormField id="po-expected" label="Perkiraan tiba" hint="Opsional, sesuai estimasi pemasok.">
            <DatePicker
              id="po-expected"
              value={expectedAt}
              onChange={setExpectedAt}
              aria-label="Perkiraan tiba"
            />
          </FormField>
        </div>

        <FormField id="po-note" label="Catatan PO" hint="Misalnya nomor referensi pemasok atau instruksi pengiriman.">
          <Textarea
            id="po-note"
            value={note}
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Opsional"
            className="min-h-20"
          />
        </FormField>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--v2-text-base)]">Bahan yang dipesan</p>
              <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">Harga satuan dipakai untuk nilai PO, bukan mengubah harga jual.</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLines((prev) => [...prev, { item_id: '', quantity: '1', unit_cost: '' }])}
            >
              <Plus className="size-3.5" />Tambah baris
            </Button>
          </div>

          <div className="space-y-2">
            {lines.map((line, index) => {
              const item = activeItems.find((entry) => entry.id === line.item_id);
              const amount = (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0);
              return (
                <div key={index} className="grid gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 sm:grid-cols-[minmax(0,1fr)_92px_118px_32px] sm:items-start">
                  <Select
                    value={line.item_id}
                    onValueChange={(value) => selectItem(index, value)}
                    options={[
                      { value: '', label: 'Pilih bahan...' },
                      ...activeItems.map((entry) => ({
                        value: entry.id,
                        label: `${entry.name} · ${formatQty(entry.quantity)} ${entry.unit}`,
                      })),
                    ]}
                    aria-label={`Bahan baris ${index + 1}`}
                  />
                  <Input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={line.quantity}
                    onChange={(event) => updateLine(index, { quantity: event.target.value })}
                    placeholder={`Jml${item ? ` (${item.unit})` : ''}`}
                    aria-label={`Jumlah baris ${index + 1}`}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={line.unit_cost}
                    onChange={(event) => updateLine(index, { unit_cost: event.target.value })}
                    placeholder="Harga satuan"
                    aria-label={`Harga satuan baris ${index + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => setLines((prev) => (prev.length === 1 ? prev.map((entry, i) => (i === 0 ? { item_id: '', quantity: '1', unit_cost: '' } : entry)) : prev.filter((_, i) => i !== index)))}
                    aria-label={`Hapus baris ${index + 1}`}
                    className="comfort-target flex size-9 items-center justify-center rounded-md text-[var(--v2-text-muted)] hover:bg-[var(--v2-danger-bg)] hover:text-[var(--v2-danger-fg)] cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                  {line.item_id && (
                    <p className="text-[11px] text-[var(--v2-text-muted)] sm:col-span-4 sm:text-right">
                      Subtotal {rupiah(amount)}{item ? ` · stok saat ini ${formatQtyUnit(item.quantity, item.unit)}` : ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-4 py-3">
          <span className="text-xs text-[var(--v2-text-muted)]">Total nilai PO</span>
          <span className="font-mono text-base font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(total)}</span>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-xs text-[var(--v2-danger-fg)]">{error}</p>
        )}

        <div className="flex justify-end gap-2 border-t border-[var(--v2-border-base)] pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
          <Button type="submit" loading={saving}>{order ? 'Simpan perubahan' : 'Simpan sebagai draft'}</Button>
        </div>
      </form>
    </DialogFrame>
  );
}

const EMPTY_SUPPLIER_FORM = {
  name: '',
  contact_name: '',
  wa: '',
  email: '',
  address: '',
  lead_days: '0',
  materials: '',
  shop_url: '',
  notes: '',
};

function SupplierDialog({
  open,
  supplier,
  onClose,
  onSaved,
}: {
  open: boolean;
  supplier: Supplier | null;
  onClose: () => void;
  onSaved: (supplier: Supplier) => void;
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_SUPPLIER_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(supplier ? {
      name: supplier.name,
      contact_name: supplier.contact_name,
      wa: supplier.wa,
      email: supplier.email,
      address: supplier.address,
      lead_days: String(supplier.lead_days),
      materials: supplier.materials,
      shop_url: supplier.shop_url,
      notes: supplier.notes,
    } : EMPTY_SUPPLIER_FORM);
    setError('');
    setSaving(false);
  }, [open, supplier]);

  const update = (key: keyof typeof EMPTY_SUPPLIER_FORM, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const payload: SupplierPayload = {
      name: form.name.trim(),
      contact_name: form.contact_name.trim(),
      wa: form.wa.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      lead_days: Number(form.lead_days),
      materials: form.materials.trim(),
      shop_url: form.shop_url.trim(),
      notes: form.notes.trim(),
    };
    setSaving(true);
    try {
      const response = supplier
        ? await api.adminUpdateSupplier(supplier.id, { ...payload, active: supplier.active })
        : await api.adminCreateSupplier(payload);
      showToast(supplier ? 'Data pemasok diperbarui.' : 'Pemasok baru berhasil ditambahkan.', 'success');
      onSaved(response.supplier);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pemasok.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogFrame open={open} onClose={onClose} title={supplier ? 'Ubah pemasok' : 'Tambah pemasok'} eyebrow="Direktori pemasok">
      <form onSubmit={submit} className="space-y-4">
        <FormField id="supplier-name" label="Nama pemasok" required>
          <Input id="supplier-name" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Mis. CV Sinar Media" maxLength={100} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="supplier-contact" label="Nama kontak">
            <Input id="supplier-contact" value={form.contact_name} onChange={(event) => update('contact_name', event.target.value)} placeholder="Opsional" maxLength={100} />
          </FormField>
          <FormField id="supplier-wa" label="WhatsApp" hint="Format 08xx atau 62xx.">
            <Input id="supplier-wa" value={form.wa} onChange={(event) => update('wa', event.target.value)} placeholder="0812xxxx" inputMode="tel" />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="supplier-email" label="Email">
            <Input id="supplier-email" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="Opsional" maxLength={160} />
          </FormField>
          <FormField id="supplier-lead" label="Estimasi kirim (hari)" hint="Dipakai untuk saran tanggal tiba.">
            <Input id="supplier-lead" type="number" min="0" max="90" step="1" value={form.lead_days} onChange={(event) => update('lead_days', event.target.value)} />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="supplier-materials" label="Bahan yang dipasok" hint="Pisahkan dengan koma.">
            <Input id="supplier-materials" value={form.materials} onChange={(event) => update('materials', event.target.value)} placeholder="Flexi 440, vinyl, tinta eco" maxLength={160} />
          </FormField>
          <FormField id="supplier-shop" label="Link toko online" hint="Marketplace atau katalog vendor.">
            <Input id="supplier-shop" type="url" value={form.shop_url} onChange={(event) => update('shop_url', event.target.value)} placeholder="https://shopee.co.id/..." maxLength={300} />
          </FormField>
        </div>
        <FormField id="supplier-address" label="Alamat">
          <Textarea id="supplier-address" value={form.address} onChange={(event) => update('address', event.target.value)} placeholder="Opsional" maxLength={240} className="min-h-20" />
        </FormField>
        <FormField id="supplier-notes" label="Catatan">
          <Textarea id="supplier-notes" value={form.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Kondisi pembayaran, jam kirim, dll." maxLength={300} className="min-h-20" />
        </FormField>
        {error && <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-xs text-[var(--v2-danger-fg)]">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-[var(--v2-border-base)] pt-4">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
          <Button type="submit" loading={saving}>Simpan pemasok</Button>
        </div>
      </form>
    </DialogFrame>
  );
}

function PurchaseOrderDetail({
  order,
  supplier,
  busy,
  onClose,
  onEdit,
  onOrder,
  onReceive,
  onCancel,
}: {
  order: PurchaseOrder | null;
  supplier: Supplier | null;
  busy: boolean;
  onClose: () => void;
  onEdit: (order: PurchaseOrder) => void;
  onOrder: (order: PurchaseOrder) => void;
  onReceive: (order: PurchaseOrder) => void;
  onCancel: (order: PurchaseOrder) => void;
}) {
  const open = Boolean(order);
  const progress = order ? purchaseOrderProgress(order) : null;
  return (
    <DialogFrame open={open} onClose={onClose} title={order?.code ?? 'Detail PO'} eyebrow={order?.supplier_name} wide>
      {order && progress && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-medium ${PO_STATUS_CLASS[order.status]}`}>
              {purchaseOrderStatusLabel(order.status)}
            </span>
            {progress.partial && (
              <span className="inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">
                Diterima sebagian
              </span>
            )}
            <span className="text-xs text-[var(--v2-text-muted)]">Dibuat {tanggal(order.created_at)} oleh {order.created_by}</span>
          </div>

          <div className="grid gap-3 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[var(--v2-text-muted)]">Pemasok</p>
              <p className="mt-1 font-medium text-[var(--v2-text-base)]">{order.supplier_name}</p>
              {supplier?.contact_name && <p className="mt-0.5 text-[var(--v2-text-muted)]">{supplier.contact_name}</p>}
              {supplier?.wa && <a href={waHref(supplier.wa, `Halo ${supplier.name}, kami ingin menanyakan pesanan ${order.code}.`)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[var(--v2-text-accent)] hover:underline">{supplier.wa}</a>}
            </div>
            <div>
              <p className="text-[var(--v2-text-muted)]">Perkiraan tiba</p>
              <p className="mt-1 font-medium text-[var(--v2-text-base)]">{tanggal(order.expected_at)}</p>
              {supplier && <p className="mt-0.5 text-[var(--v2-text-muted)]">Lead time {supplier.lead_days} hari</p>}
            </div>
            <div>
              <p className="text-[var(--v2-text-muted)]">Nilai PO</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(order.total)}</p>
              {order.received_at && <p className="mt-0.5 text-[var(--v2-text-muted)]">Diterima {tanggal(order.received_at)}</p>}
            </div>
            <div>
              <p className="text-[var(--v2-text-muted)]">Progres penerimaan</p>
              <p className="mt-1 text-[var(--v2-text-base)]"><span className="font-mono font-semibold tabular-nums">{progress.lines_complete}</span> / {progress.lines_total} baris selesai</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
                <div className="h-full rounded-[2px] bg-[var(--v2-success-fg)] transition-[width]" style={{ width: `${progress.percent}%` }} />
              </div>
              <p className="mt-1 text-[var(--v2-text-muted)]">{rupiah(calculateReceivedPurchaseOrderTotal(order.lines))} sudah masuk stok</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-[var(--v2-border-base)]">
            <table className="w-full min-w-[560px] text-xs">
              <thead className="bg-[var(--v2-bg-deep)] text-left text-[var(--v2-text-muted)]">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Bahan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Dipesan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Diterima</th>
                  <th className="px-3 py-2.5 text-right font-medium">Sisa</th>
                  <th className="px-3 py-2.5 text-right font-medium">Harga satuan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-base)]">
                {order.lines.map((line) => {
                  const remaining = remainingPurchaseOrderQuantity(line);
                  return (
                    <tr key={line.item_id}>
                      <td className="px-3 py-2.5 text-[var(--v2-text-base)]">{line.item_name}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--v2-text-muted)]">{formatQtyUnit(line.quantity, line.unit)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--v2-text-muted)]">{formatQtyUnit(line.received_quantity, line.unit)}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${remaining > 0 ? 'font-medium text-[var(--v2-warning-fg)]' : 'text-[var(--v2-text-muted)]'}`}>{formatQtyUnit(remaining, line.unit)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--v2-text-muted)]">{rupiah(line.unit_cost)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--v2-text-base)]">{rupiah(Math.round(line.quantity * line.unit_cost))}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]">
                <tr>
                  <td colSpan={5} className="px-3 py-2.5 text-right font-medium text-[var(--v2-text-muted)]">Total</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(order.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {order.note && (
            <div className="rounded-md border border-[var(--v2-border-base)] p-3 text-xs">
              <p className="text-[var(--v2-text-muted)]">Catatan</p>
              <p className="mt-1 whitespace-pre-wrap text-[var(--v2-text-muted)]">{order.note}</p>
            </div>
          )}

          {order.status === 'diterima' ? (
            <div className="flex items-start gap-2.5 rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] p-3 text-xs text-[var(--v2-success-fg)]">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <p>Semua barang sudah diterima dan stok untuk {order.lines.length} bahan bertambah otomatis.</p>
            </div>
          ) : progress.partial && (order.status === 'draft' || order.status === 'dipesan') ? (
            <div className="flex items-start gap-2.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3 text-xs text-[var(--v2-warning-fg)]">
              <Truck className="mt-0.5 size-4 shrink-0" />
              <p>Sebagian barang sudah masuk stok. Terima sisa barang saat sudah tiba; status PO berubah menjadi diterima setelah semua baris lengkap.</p>
            </div>
          ) : order.status === 'dibatalkan' && progress.received > 0 ? (
            <div className="flex items-start gap-2.5 rounded-md border border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] p-3 text-xs text-[var(--v2-text-muted)]">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <p>PO dibatalkan, tetapi barang yang sudah tercatat diterima tetap masuk stok dan tidak dikurangi otomatis.</p>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--v2-border-base)] pt-4">
            {order.status === 'draft' && (
              <>
                <Button variant="secondary" onClick={() => onEdit(order)} disabled={busy}><Pencil className="size-4" />Ubah draft</Button>
                <Button onClick={() => onOrder(order)} disabled={busy}><Send className="size-4" />Tandai dipesan</Button>
              </>
            )}
            {(order.status === 'draft' || order.status === 'dipesan') && (
              <>
                <Button variant="secondary" onClick={() => onCancel(order)} disabled={busy}><XCircle className="size-4" />Batalkan</Button>
                <Button onClick={() => onReceive(order)} disabled={busy}><TriangleIcon />Terima barang</Button>
              </>
            )}
          </div>
        </div>
      )}
    </DialogFrame>
  );
}

function ReceivePurchaseOrderDialog({
  order,
  busy,
  onClose,
  onReceive,
}: {
  order: PurchaseOrder | null;
  busy: boolean;
  onClose: () => void;
  onReceive: (order: PurchaseOrder, receipts: PurchaseOrderReceiptPayload[]) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order) return;
    setValues(Object.fromEntries(
      order.lines.map((line) => [line.item_id, String(remainingPurchaseOrderQuantity(line))]),
    ));
    setError('');
  }, [order]);

  const remainingLines = order
    ? order.lines
        .map((line) => ({ line, remaining: remainingPurchaseOrderQuantity(line) }))
        .filter((entry) => entry.remaining > 0)
    : [];
  const projectedLines = order
    ? order.lines.map((line) => {
        const added = Number(String(values[line.item_id] ?? '').replace(',', '.')) || 0;
        return {
          ...line,
          received_quantity: Math.min(line.quantity, (line.received_quantity || 0) + Math.max(added, 0)),
        };
      })
    : [];
  const projected = purchaseOrderProgress({ lines: projectedLines });
  const additionValue = remainingLines.reduce((sum, { line, remaining }) => {
    const requested = Number(String(values[line.item_id] ?? '').replace(',', '.')) || 0;
    return sum + Math.round(Math.max(0, Math.min(requested, remaining)) * line.unit_cost);
  }, 0);

  const fillAll = () => {
    if (!order) return;
    setValues(Object.fromEntries(
      order.lines.map((line) => [line.item_id, String(remainingPurchaseOrderQuantity(line))]),
    ));
    setError('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!order) return;
    const raw = order.lines
      .map((line) => ({
        item_id: line.item_id,
        quantity: Number(String(values[line.item_id] ?? '').replace(',', '.')) || 0,
      }))
      .filter((entry) => entry.quantity > 0);
    const parsed = normalizePurchaseOrderReceipts(order, raw);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setError('');
    try {
      await onReceive(order, parsed.receipts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Penerimaan barang gagal disimpan.');
    }
  };

  return (
    <DialogFrame
      open={Boolean(order)}
      onClose={() => { if (!busy) onClose(); }}
      title="Terima barang"
      eyebrow={order?.code}
      wide
    >
      {order && (
        <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">
            Isi jumlah yang benar-benar tiba. Boleh diterima bertahap; stok hanya bertambah sesuai jumlah yang dicatat di sini dan tidak mengirim WhatsApp otomatis.
          </p>

          <div className="divide-y divide-[var(--v2-border-base)] overflow-hidden rounded-md border border-[var(--v2-border-base)]">
            {remainingLines.map(({ line, remaining }) => (
              <div key={line.item_id} className="grid items-center gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--v2-text-base)]">{line.item_name}</p>
                  <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">
                    Dipesan {formatQtyUnit(line.quantity, line.unit)} · diterima {formatQtyUnit(line.received_quantity, line.unit)} · sisa <span className="font-medium text-[var(--v2-warning-fg)]">{formatQtyUnit(remaining, line.unit)}</span>
                  </p>
                </div>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  min="0"
                  max={remaining}
                  value={values[line.item_id] ?? ''}
                  onChange={(event) => setValues((prev) => ({ ...prev, [line.item_id]: event.target.value }))}
                  aria-label={`Jumlah diterima ${line.item_name}`}
                  className="text-right tabular-nums"
                  disabled={busy}
                />
              </div>
            ))}
            {remainingLines.length === 0 && (
              <p className="p-4 text-sm text-[var(--v2-text-muted)]">Semua barang pada PO ini sudah diterima.</p>
            )}
          </div>

          <div className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[var(--v2-text-muted)]">Progres setelah penerimaan ini</span>
              <span className="font-medium text-[var(--v2-text-base)]">{projected.lines_complete} / {projected.lines_total} baris · {projected.percent}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
              <div className="h-full rounded-[2px] bg-[var(--v2-success-fg)] transition-[width]" style={{ width: `${projected.percent}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[var(--v2-text-muted)]">
              <span>Tambahan nilai stok</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(additionValue)}</span>
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs text-[var(--v2-danger-fg)]">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-4">
            <Button type="button" variant="secondary" size="sm" onClick={fillAll} disabled={busy || remainingLines.length === 0}>Terima semua sisa</Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
              <Button type="submit" disabled={busy || remainingLines.length === 0}>
                <CheckCircle2 className="size-4" />{busy ? 'Menyimpan...' : 'Terima & tambah stok'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </DialogFrame>
  );
}

function TriangleIcon() {
  return <Truck className="size-4" />;
}

export function AdminProcurementPage() {
  const { data: adminData, loading: sessionLoading, error: sessionError } = useAdminData();
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<ProcurementTab>('orders');
  const [orderQuery, setOrderQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('semua');
  const [supplierQuery, setSupplierQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState<SupplierFilter>('aktif');
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
  const [prefillLine, setPrefillLine] = useState<PrefillLine | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [procurement, inventory] = await Promise.all([
        api.adminGetProcurement(),
        api.adminGetInventory(),
      ]);
      setSuppliers(procurement.suppliers ?? []);
      setOrders(procurement.purchaseOrders ?? []);
      setItems(inventory.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pengadaan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && !sessionError) void reload();
  }, [sessionLoading, sessionError, reload]);

  const latestCosts = useMemo(() => knownUnitCosts(orders), [orders]);
  const incomingLines = useMemo(() => collectIncomingPurchaseOrderLines(orders), [orders]);
  const restockPlan = useMemo(() => buildRestockPlan(items, incomingLines), [items, incomingLines]);
  const activeSuppliers = useMemo(() => suppliers.filter((supplier) => supplier.active), [suppliers]);
  const openOrders = useMemo(() => orders.filter((order) => order.status === 'draft' || order.status === 'dipesan'), [orders]);
  const openValue = useMemo(() => openOrders.reduce((sum, order) => sum + order.total, 0), [openOrders]);

  const filteredOrders = useMemo(() => {
    const query = orderQuery.trim().toLocaleLowerCase('id');
    return orders.filter((order) => {
      if (orderFilter !== 'semua' && order.status !== orderFilter) return false;
      if (!query) return true;
      const haystack = `${order.code} ${order.supplier_name} ${order.note} ${order.lines.map((line) => line.item_name).join(' ')}`;
      return haystack.toLocaleLowerCase('id').includes(query);
    });
  }, [orders, orderFilter, orderQuery]);

  const filteredSuppliers = useMemo(() => {
    const query = supplierQuery.trim().toLocaleLowerCase('id');
    return suppliers.filter((supplier) => {
      if (supplierFilter === 'aktif' && !supplier.active) return false;
      if (supplierFilter === 'arsip' && supplier.active) return false;
      if (!query) return true;
      return `${supplier.name} ${supplier.contact_name} ${supplier.wa} ${supplier.email} ${supplier.address}`
        .toLocaleLowerCase('id')
        .includes(query) ||
        `${supplier.materials} ${supplier.shop_url}`.toLocaleLowerCase('id').includes(query);
    });
  }, [suppliers, supplierFilter, supplierQuery]);

  const performanceById = useMemo(() => new Map(buildSupplierPerformance(suppliers, orders).map((entry) => [entry.supplier.id, entry])), [suppliers, orders]);

  const selectedSupplier = selectedOrder
    ? suppliers.find((supplier) => supplier.id === selectedOrder.supplier_id) ?? null
    : null;

  const openNewOrder = () => {
    setEditingOrder(null);
    setPrefillLine(null);
    setOrderDialogOpen(true);
  };

  const openNewOrderFromRestock = (entry: RestockSuggestion) => {
    setEditingOrder(null);
    setPrefillLine({
      item_id: entry.item.id,
      quantity: Math.max(entry.suggested_quantity, 1),
      unit_cost: latestCosts[entry.item.id] ?? 0,
    });
    setOrderDialogOpen(true);
  };

  const openEditOrder = (order: PurchaseOrder) => {
    setSelectedOrder(null);
    setEditingOrder(order);
    setPrefillLine(null);
    setOrderDialogOpen(true);
  };

  const openNewSupplier = () => {
    setEditingSupplier(null);
    setSupplierDialogOpen(true);
  };

  const openEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setSupplierDialogOpen(true);
  };

  const handleOrderSaved = (order: PurchaseOrder) => {
    setOrderDialogOpen(false);
    setEditingOrder(null);
    setPrefillLine(null);
    setSelectedOrder(order);
    setTab('orders');
    void reload();
  };

  const handleSupplierSaved = () => {
    setSupplierDialogOpen(false);
    setEditingSupplier(null);
    void reload();
  };

  const markOrdered = async (order: PurchaseOrder) => {
    setBusy(true);
    try {
      const response = await api.adminMarkPurchaseOrderOrdered(order.id);
      setSelectedOrder(response.purchaseOrder);
      showToast(`${order.code} ditandai dipesan.`, 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menandai PO.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitReceiveOrder = async (order: PurchaseOrder, receipts: PurchaseOrderReceiptPayload[]) => {
    setBusy(true);
    try {
      const response = await api.adminReceivePurchaseOrder(order.id, receipts);
      setSelectedOrder(response.purchaseOrder);
      setReceiveTarget(null);
      showToast(
        response.purchaseOrder.status === 'diterima'
          ? `Barang ${response.purchaseOrder.code} diterima lengkap; stok sudah bertambah.`
          : `Penerimaan ${response.purchaseOrder.code} dicatat; sisa PO masih berjalan.`,
        'success',
      );
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const toggleSupplierActive = async (supplier: Supplier) => {
    if (supplier.active) {
      setPendingAction({ kind: 'archive-supplier', supplier });
      return;
    }
    setBusy(true);
    try {
      await api.adminUpdateSupplier(supplier.id, { ...supplierPayload(supplier), active: true });
      showToast(`${supplier.name} diaktifkan kembali.`, 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengaktifkan pemasok.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = async () => {
    if (!pendingAction) return;
    setBusy(true);
    try {
      if (pendingAction.kind === 'cancel-order') {
        const response = await api.adminCancelPurchaseOrder(pendingAction.order.id);
        setSelectedOrder(response.purchaseOrder);
        showToast(`${response.purchaseOrder.code} dibatalkan.`, 'success');
      } else {
        await api.adminUpdateSupplier(pendingAction.supplier.id, {
          ...supplierPayload(pendingAction.supplier),
          active: false,
        });
        showToast(`${pendingAction.supplier.name} diarsipkan.`, 'success');
      }
      setPendingAction(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Aksi tidak dapat diselesaikan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (sessionError) {
    return <AdminShell active="procurement" title="Pengadaan"><ErrorState description={sessionError} /></AdminShell>;
  }
  if (sessionLoading || loading) {
    return <AdminShell active="procurement" title="Pengadaan"><LoadingSkeleton rows={6} /></AdminShell>;
  }

  const tabs: Array<{ key: ProcurementTab; label: string; count: number }> = [
    { key: 'orders', label: 'Pesanan Pembelian', count: orders.length },
    { key: 'restock', label: 'Rencana Restok', count: restockPlan.length },
    { key: 'suppliers', label: 'Pemasok', count: suppliers.length },
  ];

  return (
    <AdminShell
      active="procurement"
      title="Pengadaan"
      actions={
        tab === 'suppliers' ? (
          <Button size="sm" onClick={openNewSupplier}><Plus className="size-4" />Tambah pemasok</Button>
        ) : (
          <Button size="sm" onClick={openNewOrder}><Plus className="size-4" />Buat PO</Button>
        )
      }
    >
      <div className="space-y-6">
        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-border-base)] lg:grid-cols-4">
          <div className="min-w-0 bg-[var(--v2-bg-base)] p-3.5 sm:p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">PO berjalan</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)] sm:text-2xl">{openOrders.length}</p>
          </div>
          <div className="min-w-0 bg-[var(--v2-bg-base)] p-3.5 sm:p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Nilai PO berjalan</p>
            <p className="mt-1 truncate font-mono text-lg font-semibold tabular-nums text-[var(--v2-text-base)] sm:text-2xl">{rupiah(openValue)}</p>
          </div>
          <div className="min-w-0 bg-[var(--v2-bg-base)] p-3.5 sm:p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Bahan perlu restok</p>
            <p className={`mt-1 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${restockPlan.length ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-text-base)]'}`}>{restockPlan.length}</p>
          </div>
          <div className="min-w-0 bg-[var(--v2-bg-base)] p-3.5 sm:p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Pemasok aktif</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)] sm:text-2xl">{activeSuppliers.length}</p>
          </div>
        </section>

        <div role="tablist" aria-label="Bagian pengadaan" className="flex gap-1 overflow-x-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1">
          {tabs.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={tab === entry.key}
              onClick={() => setTab(entry.key)}
              className={`comfort-target shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${tab === entry.key ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]' : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'}`}
            >
              {entry.label}
              <span className="ml-1.5 font-mono text-[11px] text-[var(--v2-text-muted)]">{entry.count}</span>
            </button>
          ))}
        </div>

        {error && <ErrorState description={error} onRetry={() => void reload()} />}

        {tab === 'orders' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
                <Input value={orderQuery} onChange={(event) => setOrderQuery(event.target.value)} placeholder="Cari kode, pemasok, atau bahan..." className="h-9 pl-8 text-xs" />
              </div>
              <Select
                value={orderFilter}
                onValueChange={(value) => setOrderFilter(value as OrderFilter)}
                options={[
                  { value: 'semua', label: 'Semua status' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'dipesan', label: 'Dipesan' },
                  { value: 'diterima', label: 'Diterima' },
                  { value: 'dibatalkan', label: 'Dibatalkan' },
                ]}
                className="w-full sm:w-40"
                aria-label="Filter status PO"
              />
            </div>

            {filteredOrders.length === 0 ? (
              <EmptyState
                title={orders.length === 0 ? 'Belum ada pesanan pembelian' : 'Tidak ada PO yang cocok'}
                description={orders.length === 0 ? 'Buat PO untuk mencatat pembelian bahan dan menambah stok secara otomatis saat barang tiba.' : 'Ubah kata kunci atau filter status untuk melihat PO lain.'}
                actionLabel={orders.length === 0 ? 'Buat PO pertama' : undefined}
                onAction={orders.length === 0 ? openNewOrder : undefined}
              />
            ) : (
              <>
                <div className="space-y-3 md:hidden">
                  {filteredOrders.map((order) => (
                    <button key={order.id} type="button" onClick={() => setSelectedOrder(order)} className="w-full cursor-pointer space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-left transition-colors hover:border-[var(--v2-border-strong)]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-[var(--v2-text-muted)]">{order.code}</p>
                          <p className="mt-0.5 truncate text-sm font-medium text-[var(--v2-text-base)]">{order.supplier_name}</p>
                        </div>
                        <span className={`shrink-0 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-medium ${PO_STATUS_CLASS[order.status]}`}>{purchaseOrderStatusLabel(order.status)}</span>
                      </div>
                      <div className="flex items-end justify-between gap-3 border-t border-[var(--v2-border-base)] pt-2.5">
                        <div>
                          <p className="text-[11px] text-[var(--v2-text-muted)]">{order.lines.length} bahan · tiba {tanggal(order.expected_at)}</p>
                          {orderReceiptHint(order) && <p className="mt-0.5 text-[11px] font-medium text-[var(--v2-warning-fg)]">{orderReceiptHint(order)}</p>}
                          <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">Dibuat {tanggal(order.created_at)}</p>
                        </div>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(order.total)}</p>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="hidden overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] md:block">
                  <table className="w-full text-sm">
                    <thead className="border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-left text-xs text-[var(--v2-text-muted)]">
                      <tr>
                        <th className="px-4 py-3 font-medium">PO / Pemasok</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Bahan</th>
                        <th className="px-4 py-3 font-medium">Perkiraan tiba</th>
                        <th className="px-4 py-3 text-right font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--v2-border-base)]">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} onClick={() => setSelectedOrder(order)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedOrder(order); } }} className="cursor-pointer transition-colors hover:bg-[var(--v2-bg-layer-02)]">
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs text-[var(--v2-text-muted)]">{order.code}</p>
                            <p className="mt-0.5 font-medium text-[var(--v2-text-base)]">{order.supplier_name}</p>
                          </td>
                          <td className="px-4 py-3"><span className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-medium ${PO_STATUS_CLASS[order.status]}`}>{purchaseOrderStatusLabel(order.status)}</span></td>
                          <td className="px-4 py-3 text-xs text-[var(--v2-text-muted)]">
                            {order.lines.length} bahan
                            {orderReceiptHint(order) && <p className="mt-0.5 text-[11px] font-medium text-[var(--v2-warning-fg)]">{orderReceiptHint(order)}</p>}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--v2-text-muted)]">{tanggal(order.expected_at)}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">{rupiah(order.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {tab === 'restock' && (
          <section className="space-y-4">
            <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 text-xs text-[var(--v2-text-muted)]">
              <div className="flex items-start gap-2.5">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--v2-warning-fg)]" />
                <p>Rencana restok otomatis menyorot bahan aktif dengan stok di bawah minimum. Target pengisian adalah dua kali batas minimum, dikurangi stok saat ini dan sisa barang yang belum diterima pada PO draft/dipesan.</p>
              </div>
            </div>

            {restockPlan.length === 0 ? (
              <EmptyState title="Stok dalam kondisi aman" description="Semua bahan aktif berada di atas batas minimum atau sudah tercakup pesanan pembelian berjalan." />
            ) : (
              <div className="space-y-3">
                {restockPlan.map((entry) => {
                  const estimated = Math.round((latestCosts[entry.item.id] ?? 0) * entry.suggested_quantity);
                  return (
                    <div key={entry.item.id} className="flex flex-col gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md ${entry.urgency === 'kritis' ? 'bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]' : 'bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'}`}>
                          <Boxes className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-[var(--v2-text-base)]">{entry.item.name}</p>
                            <span className={`rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] font-medium ${entry.urgency === 'kritis' ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]' : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'}`}>{entry.urgency === 'kritis' ? 'Kritis' : 'Menipis'}</span>
                          </div>
                          <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Stok {formatQtyUnit(entry.item.quantity, entry.item.unit)} · minimum {formatQtyUnit(entry.item.minimum_quantity, entry.item.unit)}{entry.incoming_quantity > 0 ? ` · ${formatQty(entry.incoming_quantity)} ${entry.item.unit} dalam PO` : ''}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">{CATEGORY_LABELS[entry.item.category] ?? entry.item.category} · target {formatQtyUnit(entry.target_quantity, entry.item.unit)}{estimated > 0 ? ` · estimasi ${rupiah(estimated)}` : ''}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--v2-border-base)] pt-3 sm:border-0 sm:pt-0">
                        <p className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">+{formatQty(entry.suggested_quantity)} {entry.item.unit}</p>
                        <Button size="sm" variant="secondary" onClick={() => openNewOrderFromRestock(entry)}><ShoppingCart className="size-3.5" />Buat PO</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'suppliers' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
                <Input value={supplierQuery} onChange={(event) => setSupplierQuery(event.target.value)} placeholder="Cari pemasok atau kontak..." className="h-9 pl-8 text-xs" />
              </div>
              <Select value={supplierFilter} onValueChange={(value) => setSupplierFilter(value as SupplierFilter)} options={[{ value: 'aktif', label: 'Pemasok aktif' }, { value: 'arsip', label: 'Diarsipkan' }, { value: 'semua', label: 'Semua pemasok' }]} className="w-full sm:w-40" aria-label="Filter pemasok" />
            </div>

            {filteredSuppliers.length === 0 ? (
              <EmptyState title={suppliers.length === 0 ? 'Belum ada pemasok' : 'Tidak ada pemasok yang cocok'} description={suppliers.length === 0 ? 'Tambahkan pemasok agar rencana restok bisa langsung menjadi pesanan pembelian.' : 'Ubah filter atau kata kunci untuk melihat pemasok lain.'} actionLabel={suppliers.length === 0 ? 'Tambah pemasok' : undefined} onAction={suppliers.length === 0 ? openNewSupplier : undefined} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredSuppliers.map((supplier) => {
                  const supplierOrders = orders.filter((order) => order.supplier_id === supplier.id && (order.status === 'draft' || order.status === 'dipesan'));
                  const performance = performanceById.get(supplier.id);
                  return (
                    <article key={supplier.id} className={`flex flex-col rounded-lg border bg-[var(--v2-bg-base)] p-4 ${supplier.active ? 'border-[var(--v2-border-base)]' : 'border-dashed border-[var(--v2-border-base)] opacity-75'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] font-mono text-xs font-semibold text-[var(--v2-text-base)]">{supplierInitials(supplier.name)}</span>
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-[var(--v2-text-base)]">{supplier.name}</h3>
                            <p className="truncate text-xs text-[var(--v2-text-muted)]">{supplier.contact_name || 'Tanpa nama kontak'}</p>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-medium ${supplier.active ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]' : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'}`}>{supplier.active ? 'Aktif' : 'Arsip'}</span>
                      </div>
                      <dl className="mt-4 flex-1 space-y-1.5 text-xs">
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">WhatsApp</dt><dd className="truncate text-right text-[var(--v2-text-muted)]">{supplier.wa || '-'}</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">Bahan</dt><dd className="truncate text-right text-[var(--v2-text-muted)]">{supplier.materials || '-'}</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">Lead time</dt><dd className="text-right text-[var(--v2-text-muted)]">{supplier.lead_days} hari</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">PO berjalan</dt><dd className="text-right text-[var(--v2-text-muted)]">{supplierOrders.length}</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">Tepat waktu</dt><dd className="text-right text-[var(--v2-text-muted)]">{performance?.on_time_percent != null ? `${performance.on_time_percent}% (${performance.on_time_orders}/${performance.scheduled_orders})` : '-'}</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-[var(--v2-text-muted)]">Lead time aktual</dt><dd className="text-right text-[var(--v2-text-muted)]">{performance?.avg_lead_days != null ? `${performance.avg_lead_days} hari` : '-'}</dd></div>
                        {performance && performance.overdue_orders > 0 && <div className="flex justify-between gap-3"><dt className="text-[var(--v2-warning-fg)]">Terlambat</dt><dd className="text-right font-medium text-[var(--v2-warning-fg)]">{performance.overdue_orders} PO</dd></div>}
                      </dl>
                      {supplier.address && <p className="mt-2 line-clamp-2 text-[11px] text-[var(--v2-text-muted)]">{supplier.address}</p>}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-3">
                        <div className="flex gap-1">
                          {supplier.wa && <a href={waHref(supplier.wa, `Halo ${supplier.contact_name || supplier.name},`)} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]">Chat</a>}
                          {supplier.shop_url && <a href={supplier.shop_url} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]">Toko</a>}
                          <button type="button" onClick={() => openEditSupplier(supplier)} className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer">Ubah</button>
                        </div>
                        <button type="button" onClick={() => void toggleSupplierActive(supplier)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] disabled:opacity-50 cursor-pointer">
                          {supplier.active ? <Archive className="size-3.5" /> : <ArchiveRestore className="size-3.5" />}
                          {supplier.active ? 'Arsipkan' : 'Aktifkan'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      <PurchaseOrderDialog
        open={orderDialogOpen}
        suppliers={suppliers}
        items={items}
        latestCosts={latestCosts}
        order={editingOrder}
        prefill={prefillLine}
        onClose={() => { setOrderDialogOpen(false); setEditingOrder(null); setPrefillLine(null); }}
        onSaved={handleOrderSaved}
      />
      <SupplierDialog
        open={supplierDialogOpen}
        supplier={editingSupplier}
        onClose={() => { setSupplierDialogOpen(false); setEditingSupplier(null); }}
        onSaved={handleSupplierSaved}
      />
      <PurchaseOrderDetail
        order={selectedOrder}
        supplier={selectedSupplier}
        busy={busy}
        onClose={() => setSelectedOrder(null)}
        onEdit={openEditOrder}
        onOrder={(order) => void markOrdered(order)}
        onReceive={(order) => setReceiveTarget(order)}
        onCancel={(order) => setPendingAction({ kind: 'cancel-order', order })}
      />
      <ReceivePurchaseOrderDialog
        order={receiveTarget}
        busy={busy}
        onClose={() => setReceiveTarget(null)}
        onReceive={submitReceiveOrder}
      />
      <ConfirmationDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.kind === 'cancel-order' ? 'Batalkan pesanan pembelian?' : 'Arsipkan pemasok?'}
        description={pendingAction?.kind === 'cancel-order' ? `${pendingAction.order.code} akan ditandai dibatalkan. Barang yang sudah diterima tetap tercatat di stok dan tidak dikurangi otomatis.` : `Pemasok ${pendingAction?.supplier.name ?? ''} tidak akan muncul saat membuat PO baru. Riwayat PO tetap tersimpan.`}
        confirmLabel={pendingAction?.kind === 'cancel-order' ? 'Batalkan PO' : 'Arsipkan' }
        destructive
        loading={busy}
        onConfirm={() => void confirmAction()}
        onCancel={() => setPendingAction(null)}
      />
    </AdminShell>
  );
}
