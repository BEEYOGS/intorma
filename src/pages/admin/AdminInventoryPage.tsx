import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowDownLeft, ArrowUpRight, Boxes, CircleAlert, ClipboardCheck, Clock3, Pencil, Plus, Search, ShieldCheck, Undo2 } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { INVENTORY_CATEGORIES, isLowInventory } from '../../lib/inventory';
import type { LaporanMutasi } from '../../lib/stok-audit';
import { api } from '../../lib/api';
import { useAdminData } from './useAdminData';
import type { InventoryCategory, InventoryItem, InventoryMovement, InventoryMovementType } from '../../lib/types';

const EMPTY_ITEM_FORM = {
  name: '',
  category: 'media' as InventoryCategory,
  unit: 'pcs',
  minimum_quantity: '0',
};

const CATEGORY_LABELS = Object.fromEntries(
  INVENTORY_CATEGORIES.map((category) => [category.value, category.label]),
) as Record<InventoryCategory, string>;

function formatStock(value: number) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(value);
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

export function AdminInventoryPage() {
  const { data: adminData, loading: sessionLoading, error: sessionError } = useAdminData();
  const { showToast } = useToast();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [audit, setAudit] = useState<LaporanMutasi>({ total: 0, konsisten: 0, temuan: [], ok: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [savingItem, setSavingItem] = useState(false);
  const [movementItem, setMovementItem] = useState<InventoryItem | null>(null);
  const [movementType, setMovementType] = useState<InventoryMovementType>('in');
  const [movementQuantity, setMovementQuantity] = useState('');
  const [movementNote, setMovementNote] = useState('');
  const [movementOrderCode, setMovementOrderCode] = useState('');
  const [savingMovement, setSavingMovement] = useState(false);
  const [stocktakeItem, setStocktakeItem] = useState<InventoryItem | null>(null);
  const [stocktakeQuantity, setStocktakeQuantity] = useState('');
  const [stocktakeNote, setStocktakeNote] = useState('');
  const [savingStocktake, setSavingStocktake] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<InventoryItem | null>(null);
  const [savingArchive, setSavingArchive] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.adminGetInventory();
      setItems(response.items ?? []);
      setMovements(response.movements ?? []);
      setAudit(response.audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat inventaris.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && !sessionError) void reload();
  }, [sessionLoading, sessionError, reload]);

  useEffect(() => {
    if (!itemDialogOpen && !movementItem && !stocktakeItem) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setItemDialogOpen(false);
        setMovementItem(null);
        setStocktakeItem(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [itemDialogOpen, movementItem, stocktakeItem]);

  const activeItems = items.filter((item) => item.active);
  const lowStockItems = activeItems.filter(isLowInventory);
  const linkableOrders = useMemo(
    () => (adminData?.orders ?? [])
      .filter((order) => order.status !== 'batal')
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [adminData?.orders],
  );
  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id');
    return items.filter((item) => {
      if (statusFilter === 'active' && !item.active) return false;
      if (statusFilter === 'archived' && item.active) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (normalizedQuery && !`${item.name} ${CATEGORY_LABELS[item.category]} ${item.unit}`.toLocaleLowerCase('id').includes(normalizedQuery)) return false;
      return true;
    });
  }, [items, statusFilter, categoryFilter, query]);

  const openNewItem = () => {
    setEditingItem(null);
    setItemForm(EMPTY_ITEM_FORM);
    setItemDialogOpen(true);
  };

  const openEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setItemForm({
      name: item.name,
      category: item.category,
      unit: item.unit,
      minimum_quantity: String(item.minimum_quantity),
    });
    setItemDialogOpen(true);
  };

  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingItem(true);
    try {
      const payload = {
        name: itemForm.name.trim(),
        category: itemForm.category,
        unit: itemForm.unit.trim(),
        minimum_quantity: Number(itemForm.minimum_quantity),
      };
      if (editingItem) {
        await api.adminUpdateInventoryItem(editingItem.id, { ...payload, active: editingItem.active });
        showToast('Data bahan berhasil diperbarui.', 'success');
      } else {
        await api.adminCreateInventoryItem(payload);
        showToast('Bahan baru berhasil ditambahkan.', 'success');
      }
      setItemDialogOpen(false);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan bahan.', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const openMovement = (item: InventoryItem, type: InventoryMovementType) => {
    setMovementItem(item);
    setMovementType(type);
    setMovementQuantity('');
    setMovementNote('');
    setMovementOrderCode('');
  };

  const saveMovement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!movementItem) return;
    setSavingMovement(true);
    try {
      await api.adminRecordInventoryMovement(movementItem.id, {
        type: movementType,
        quantity: Number(movementQuantity),
        note: movementNote.trim(),
        order_code: movementType === 'out' ? movementOrderCode || null : null,
      });
      showToast(movementType === 'in' ? 'Stok masuk berhasil dicatat.' : 'Penggunaan stok berhasil dicatat.', 'success');
      setMovementItem(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencatat pergerakan stok.', 'error');
    } finally {
      setSavingMovement(false);
    }
  };

  const openStocktake = (item: InventoryItem) => {
    setStocktakeItem(item);
    setStocktakeQuantity(String(item.quantity));
    setStocktakeNote('');
  };

  const saveStocktake = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!stocktakeItem) return;
    setSavingStocktake(true);
    try {
      const result = await api.adminRecordInventoryStocktake(stocktakeItem.id, {
        quantity: Number(stocktakeQuantity),
        note: stocktakeNote.trim(),
      });
      showToast(
        result.unchanged ? 'Jumlah fisik sama dengan saldo. Pengecekan dicatat.' : 'Stock opname berhasil; selisih dicatat di riwayat.',
        'success',
      );
      setStocktakeItem(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencatat stock opname.', 'error');
    } finally {
      setSavingStocktake(false);
    }
  };

  const setItemActive = async () => {
    if (!archiveTarget) return;
    setSavingArchive(true);
    try {
      await api.adminUpdateInventoryItem(archiveTarget.id, {
        name: archiveTarget.name,
        category: archiveTarget.category,
        unit: archiveTarget.unit,
        minimum_quantity: archiveTarget.minimum_quantity,
        active: !archiveTarget.active,
      });
      showToast(archiveTarget.active ? 'Bahan diarsipkan; riwayat stok tetap tersimpan.' : 'Bahan diaktifkan kembali.', 'success');
      setArchiveTarget(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status bahan.', 'error');
    } finally {
      setSavingArchive(false);
    }
  };

  if (sessionError) {
    return <AdminShell active="inventory" title="Inventaris"><ErrorState description={sessionError} /></AdminShell>;
  }
  if (sessionLoading || loading) {
    return <AdminShell active="inventory" title="Inventaris"><LoadingSkeleton rows={6} /></AdminShell>;
  }

  return (
    <AdminShell
      active="inventory"
      title="Inventaris"
      actions={<Button size="sm" onClick={openNewItem}><Plus className="size-4" />Tambah bahan</Button>}
    >
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryCard icon={<Boxes className="size-4" />} label="Bahan aktif" value={String(activeItems.length)} detail="Material terdaftar" />
          <SummaryCard icon={<CircleAlert className="size-4" />} label="Perlu restok" value={String(lowStockItems.length)} detail="Sudah menyentuh batas minimum" warning={lowStockItems.length > 0} />
          <SummaryCard icon={<Clock3 className="size-4" />} label="Transaksi tercatat" value={String(movements.length)} detail="100 pergerakan terbaru" />
        </div>

        {/* Pemeriksaan konsistensi catatan mutasi stok (stok-audit.ts). */}
        {audit && (
        <section
          aria-label="Pemeriksaan konsistensi catatan stok"
          className={`rounded-lg border p-4 sm:p-5 ${
            audit.ok
              ? 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]'
              : 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]'
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md ${
                audit.ok
                  ? 'bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                  : 'bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
              }`}
            >
              {audit.ok ? <ShieldCheck className="size-4" /> : <CircleAlert className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">
                {audit.ok
                  ? 'Catatan stok konsisten'
                  : `${audit.temuan.length} catatan stok tidak konsisten`}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                {audit.ok
                  ? `${audit.total} transaksi terakhir diperiksa: saldo sebelum + perubahan selalu sama dengan saldo sesudah.`
                  : 'Ada transaksi yang saldo sebelum + perubahannya tidak sama dengan saldo sesudah. Periksa dulu sebelum memakai angka stok untuk laporan.'}
              </p>
              {!audit.ok && (
                <ul className="mt-3 space-y-2">
                  {audit.temuan.slice(0, 5).map((temuan) => (
                    <li
                      key={temuan.movement.id}
                      className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-bg-base)] p-3 text-xs"
                    >
                      <p className="font-mono font-medium text-[var(--v2-danger-fg)]">{temuan.ringkasan}</p>
                      <p className="mt-1 leading-relaxed text-[var(--v2-text-muted)]">
                        {temuan.errors.join('; ')}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-[var(--v2-text-muted)]">
                        {formatDate(temuan.movement.created_at)} · {temuan.movement.actor}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
        )}

        {lowStockItems.length > 0 && (
          <section aria-label="Peringatan stok menipis" className="rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]"><CircleAlert className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Stok perlu diperiksa</h2>
                <p className="mt-1 text-xs text-[var(--v2-text-muted)]">{lowStockItems.length} bahan berada di atau di bawah batas minimum.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {lowStockItems.slice(0, 8).map((item) => (
                    <button key={item.id} type="button" onClick={() => openMovement(item, 'in')} className="rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--v2-warning-fg)] hover:bg-[var(--v2-warning-bg)] cursor-pointer">
                      {item.name} · {formatStock(item.quantity)} {item.unit}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {error ? <ErrorState description={error} onRetry={() => void reload()} /> : (
          <section className="overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
            <div className="flex flex-col gap-3 border-b border-[var(--v2-border-base)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold">Daftar bahan</h2>
                <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Saldo berubah lewat transaksi atau stock opname; semua selisih masuk ke riwayat.</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative block min-w-48">
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--v2-text-muted)]" />
                  <Input aria-label="Cari bahan" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari bahan…" className="pl-9" />
                </label>
                <Select aria-label="Filter kategori" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="sm:w-48">
                  <option value="all">Semua kategori</option>
                  {INVENTORY_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                </Select>
              </div>
            </div>
            <div className="flex gap-1 border-b border-[var(--v2-border-base)] px-4 pt-2">
              {([['active', 'Aktif'], ['archived', 'Arsip'], ['all', 'Semua']] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setStatusFilter(value)} className={`border-b-2 px-3 py-2 text-xs font-medium ${statusFilter === value ? 'border-[var(--v2-text-base)] text-[var(--v2-text-base)]' : 'border-transparent text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'}`}>
                  {label}
                </button>
              ))}
            </div>
            {filteredItems.length === 0 ? (
              <div className="p-4"><EmptyState title={items.length ? 'Tidak ada hasil' : 'Inventaris masih kosong'} description={items.length ? 'Coba ubah kata kunci atau filter yang dipilih.' : 'Tambahkan bahan produksi untuk mulai mencatat saldo dan transaksi stok.'} actionLabel={!items.length ? 'Tambah bahan pertama' : undefined} onAction={!items.length ? openNewItem : undefined} /></div>
            ) : (
              <div className="divide-y divide-[var(--v2-border-base)]">
                {filteredItems.map((item) => {
                  const low = item.active && isLowInventory(item);
                  return (
                    <article key={item.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold">{item.name}</h3>
                          <span className="oc-tag font-sans">{CATEGORY_LABELS[item.category]}</span>
                          {!item.active && <span className="oc-tag font-sans">Diarsipkan</span>}
                          {low && <span className="inline-flex h-5 items-center rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">Stok menipis</span>}
                        </div>
                        <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Batas minimum: {formatStock(item.minimum_quantity)} {item.unit} · Diperbarui {formatDate(item.updated_at)}</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                        <div className="min-w-24 sm:text-right">
                          <p className={`text-lg font-semibold tabular-nums ${low ? 'text-[var(--v2-warning-fg)]' : ''}`}>{formatStock(item.quantity)} <span className="text-xs font-normal text-[var(--v2-text-muted)]">{item.unit}</span></p>
                          <p className="text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">Saldo saat ini</p>
                        </div>
                        <div className="flex items-center gap-1">
                          {item.active && <>
                            <Button variant="secondary" size="sm" onClick={() => openMovement(item, 'in')} aria-label={`Catat stok masuk ${item.name}`}><ArrowDownLeft className="size-3.5" /><span className="hidden md:inline">Masuk</span></Button>
                            <Button variant="secondary" size="sm" onClick={() => openMovement(item, 'out')} aria-label={`Catat stok keluar ${item.name}`}><ArrowUpRight className="size-3.5" /><span className="hidden md:inline">Keluar</span></Button>
                            <Button variant="secondary" size="sm" onClick={() => openStocktake(item)} aria-label={`Stock opname ${item.name}`} title="Stock opname"><ClipboardCheck className="size-3.5" /><span className="hidden xl:inline">Opname</span></Button>
                          </>}
                          <button type="button" onClick={() => openEditItem(item)} aria-label={`Edit ${item.name}`} title="Edit bahan" className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"><Pencil className="size-4" /></button>
                          <button type="button" onClick={() => setArchiveTarget(item)} aria-label={item.active ? `Arsipkan ${item.name}` : `Aktifkan ${item.name}`} title={item.active ? 'Arsipkan bahan' : 'Aktifkan kembali'} className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]">{item.active ? <Archive className="size-4" /> : <Undo2 className="size-4" />}</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <section className="overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
          <div className="border-b border-[var(--v2-border-base)] px-4 py-4 sm:px-5">
            <h2 className="text-sm font-semibold">Riwayat pergerakan stok</h2>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Transaksi terakhir beserta saldo sebelum dan sesudahnya.</p>
          </div>
          {movements.length === 0 ? (
            <div className="p-4"><EmptyState title="Belum ada transaksi" description="Stok akan berubah setelah transaksi masuk atau keluar dicatat." /></div>
          ) : (
            <div className="divide-y divide-[var(--v2-border-base)]">
              {movements.slice(0, 30).map((movement) => (
                <div key={movement.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${movement.type === 'in' ? 'bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]' : 'bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'}`}>{movement.type === 'in' ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{movement.item_name} <span className={movement.type === 'in' ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-info-fg)]'}>{movement.type === 'in' ? '+' : '−'}{formatStock(movement.quantity)}</span></p>
                      <p className="truncate text-xs text-[var(--v2-text-muted)]">{movement.note}</p>
                      {movement.order_code && <p className="mt-1 font-mono text-[10px] font-medium tabular-nums text-[var(--v2-text-accent)]">Pesanan terkait: {movement.order_code}</p>}
                    </div>
                  </div>
                  <div className="pl-10 text-left text-xs text-[var(--v2-text-muted)] sm:pl-0 sm:text-right">
                    <p>{formatStock(movement.previous_quantity)} → {formatStock(movement.new_quantity)}</p>
                    <p>{formatDate(movement.created_at)} · {movement.actor}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {itemDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="inventory-item-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setItemDialogOpen(false); }}>
          <form onSubmit={saveItem} className="w-full max-w-lg rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 shadow-[var(--v2-elevation-floating)] sm:p-6">
            <h2 id="inventory-item-dialog-title" className="text-base font-semibold">{editingItem ? 'Edit data bahan' : 'Tambah bahan'}</h2>
            <p className="mt-1 text-sm text-[var(--v2-text-muted)]">Saldo awal mulai dari nol. Catat penerimaan pertama sebagai transaksi masuk.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FormField id="inventory-name" label="Nama bahan" required className="sm:col-span-2"><Input id="inventory-name" autoFocus required maxLength={100} value={itemForm.name} onChange={(event) => setItemForm((state) => ({ ...state, name: event.target.value }))} placeholder="Contoh: Vinyl putih glossy" /></FormField>
              <FormField id="inventory-category" label="Kategori" required><Select id="inventory-category" value={itemForm.category} onChange={(event) => setItemForm((state) => ({ ...state, category: event.target.value as InventoryCategory }))}>{INVENTORY_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</Select></FormField>
              <FormField id="inventory-unit" label="Satuan" required hint="Contoh: meter, liter, lembar"><Input id="inventory-unit" required maxLength={20} value={itemForm.unit} onChange={(event) => setItemForm((state) => ({ ...state, unit: event.target.value }))} /></FormField>
              <FormField id="inventory-minimum" label="Batas minimum" hint="Peringatan muncul saat stok ≤ batas ini."><Input id="inventory-minimum" type="number" min="0" max="1000000000" step="0.001" required value={itemForm.minimum_quantity} onChange={(event) => setItemForm((state) => ({ ...state, minimum_quantity: event.target.value }))} /></FormField>
            </div>
            <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setItemDialogOpen(false)} disabled={savingItem}>Batal</Button><Button type="submit" loading={savingItem}>{editingItem ? 'Simpan perubahan' : 'Tambah bahan'}</Button></div>
          </form>
        </div>
      )}

      {stocktakeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="inventory-stocktake-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setStocktakeItem(null); }}>
          <form onSubmit={saveStocktake} className="w-full max-w-lg rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 shadow-[var(--v2-elevation-floating)] sm:p-6">
            <h2 id="inventory-stocktake-dialog-title" className="text-base font-semibold">Stock opname</h2>
            <p className="mt-1 text-sm text-[var(--v2-text-muted)]">Hitung jumlah fisik <strong>{stocktakeItem.name}</strong>, lalu masukkan hasilnya. Saldo sistem saat ini {formatStock(stocktakeItem.quantity)} {stocktakeItem.unit}.</p>
            <div className="mt-5 space-y-4">
              <FormField id="inventory-stocktake-quantity" label={`Jumlah fisik (${stocktakeItem.unit})`} required hint="Jika berbeda, selisihnya akan dicatat sebagai transaksi masuk atau keluar."><Input id="inventory-stocktake-quantity" type="number" min="0" max="1000000000" step="0.001" required autoFocus value={stocktakeQuantity} onChange={(event) => setStocktakeQuantity(event.target.value)} /></FormField>
              <FormField id="inventory-stocktake-note" label="Catatan pengecekan" required hint="Contoh: hitung fisik rak produksi, 4 Des 2026"><Textarea id="inventory-stocktake-note" required maxLength={200} value={stocktakeNote} onChange={(event) => setStocktakeNote(event.target.value)} placeholder="Tuliskan catatan stock opname" /></FormField>
            </div>
            <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setStocktakeItem(null)} disabled={savingStocktake}>Batal</Button><Button type="submit" loading={savingStocktake}>Simpan hasil opname</Button></div>
          </form>
        </div>
      )}

      {movementItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="inventory-movement-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setMovementItem(null); }}>
          <form onSubmit={saveMovement} className="w-full max-w-lg rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 shadow-[var(--v2-elevation-floating)] sm:p-6">
            <h2 id="inventory-movement-dialog-title" className="text-base font-semibold">{movementType === 'in' ? 'Catat stok masuk' : 'Catat stok keluar'}</h2>
            <p className="mt-1 text-sm text-[var(--v2-text-muted)]">{movementItem.name} · saldo sekarang {formatStock(movementItem.quantity)} {movementItem.unit}</p>
            <div className="mt-5 space-y-4">
              <FormField id="inventory-movement-type" label="Jenis transaksi"><Select id="inventory-movement-type" value={movementType} onChange={(event) => { const nextType = event.target.value as InventoryMovementType; setMovementType(nextType); if (nextType === 'in') setMovementOrderCode(''); }}><option value="in">Stok masuk</option><option value="out">Stok keluar / terpakai</option></Select></FormField>
              {movementType === 'out' && <FormField id="inventory-movement-order" label="Tautkan ke pesanan" hint="Opsional. Referensi ini tampil di riwayat stok."><Select id="inventory-movement-order" value={movementOrderCode} onChange={(event) => setMovementOrderCode(event.target.value)}><option value="">Tidak terkait pesanan</option>{linkableOrders.map((order) => <option key={order.code} value={order.code}>{order.code} · {order.service_label} · {order.name}</option>)}</Select></FormField>}
              <FormField id="inventory-movement-quantity" label={`Jumlah (${movementItem.unit})`} required><Input id="inventory-movement-quantity" type="number" min="0.001" max="1000000000" step="0.001" required autoFocus value={movementQuantity} onChange={(event) => setMovementQuantity(event.target.value)} placeholder="0" /></FormField>
              <FormField id="inventory-movement-note" label={movementType === 'out' && movementOrderCode ? 'Rincian pemakaian' : 'Alasan / catatan'} required hint={movementType === 'out' && movementOrderCode ? `Pemakaian bahan untuk pesanan ${movementOrderCode}.` : 'Contoh: pembelian supplier atau pemakaian untuk produksi.'}><Textarea id="inventory-movement-note" required minLength={1} maxLength={200} value={movementNote} onChange={(event) => setMovementNote(event.target.value)} placeholder={movementType === 'out' ? 'Tuliskan bahan yang dipakai' : 'Tuliskan alasan transaksi stok'} /></FormField>
            </div>
            <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setMovementItem(null)} disabled={savingMovement}>Batal</Button><Button type="submit" loading={savingMovement}>{movementType === 'in' ? 'Simpan stok masuk' : 'Catat stok keluar'}</Button></div>
          </form>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.active ? 'Arsipkan bahan?' : 'Aktifkan kembali bahan?'}
        description={archiveTarget?.active ? `“${archiveTarget?.name}” tidak lagi muncul di daftar aktif. Saldo dan riwayat transaksi tetap tersimpan.` : `“${archiveTarget?.name}” akan kembali tersedia untuk transaksi stok.`}
        confirmLabel={archiveTarget?.active ? 'Arsipkan bahan' : 'Aktifkan bahan'}
        destructive={Boolean(archiveTarget?.active)}
        loading={savingArchive}
        onConfirm={() => void setItemActive()}
        onCancel={() => setArchiveTarget(null)}
      />
    </AdminShell>
  );
}

function SummaryCard({
  icon, label, value, detail, warning = false,
}: { icon: React.ReactNode; label: string; value: string; detail: string; warning?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${warning ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]' : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-[var(--v2-text-muted)]">{label}</p>
        <span className={`flex size-8 items-center justify-center rounded-[4px] border-[0.5px] ${warning ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]' : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'}`}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-[var(--v2-text-muted)]">{detail}</p>
    </div>
  );
}
