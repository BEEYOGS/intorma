import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ExternalLink,
  MessageCircle,
  PackageSearch,
  Search,
  Store,
  Truck,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { waHref, rupiah } from '../../lib/format';
import { buildRestockPlan, buildSupplierPerformance, summarizeSupplierPerformance } from '../../lib/procurement';
import { supplierInitials } from '../../lib/procurement';
import type { InventoryItem, PurchaseOrder, Supplier } from '../../lib/types';

const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

function materialTokens(materials: string): string[] {
  return materials
    .split(/[,;/]/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length >= 3);
}

function stockMessage(supplier: Supplier, lines: Array<{ name: string; quantity: number; unit: string }>): string {
  const greeting = 'Halo ' + (supplier.contact_name || supplier.name) + ',';
  if (lines.length === 0) {
    return greeting + '\n\nKami ingin menanyakan ketersediaan dan harga bahan: ' + (supplier.materials || 'sesuai katalog toko') + '.\n\nMohon dibantu info stok dan estimasi kirim. Terima kasih.';
  }
  return (
    greeting +
    '\n\nKami mau restock:\n' +
    lines.map((line) => '- ' + line.name + ': ' + line.quantity + ' ' + line.unit).join('\n') +
    '\n\nMohon info harga, ketersediaan, dan estimasi kirim. Terima kasih.'
  );
}

export function AdminVendorsPage() {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'aktif' | 'semua' | 'nonaktif'>('aktif');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [procurement, stock] = await Promise.all([api.adminGetProcurement(), api.adminGetInventory()]);
      setSuppliers(procurement.suppliers ?? []);
      setOrders(procurement.purchaseOrders ?? []);
      setInventory(stock.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data vendor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const performance = useMemo(() => buildSupplierPerformance(suppliers, orders), [suppliers, orders]);
  const summary = useMemo(() => summarizeSupplierPerformance(performance), [performance]);
  const incoming = useMemo(
    () =>
      orders
        .filter((order) => order.status === 'draft' || order.status === 'dipesan')
        .flatMap((order) => order.lines.map((line) => ({ item_id: line.item_id, quantity: line.quantity - line.received_quantity }))),
    [orders],
  );
  const restock = useMemo(() => buildRestockPlan(inventory, incoming), [inventory, incoming]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return performance
      .filter((entry) => {
        if (status === 'aktif' && !entry.supplier.active) return false;
        if (status === 'nonaktif' && entry.supplier.active) return false;
        if (!q) return true;
        const hay = [entry.supplier.name, entry.supplier.contact_name, entry.supplier.wa, entry.supplier.materials, entry.supplier.notes].join(' ').toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => Number(b.supplier.active) - Number(a.supplier.active) || (b.last_order_at ?? '').localeCompare(a.last_order_at ?? ''));
  }, [performance, query, status]);

  const copyForVendor = async (supplier: Supplier) => {
    const tokens = materialTokens(supplier.materials);
    const lines = restock
      .filter((entry) => {
        const name = entry.item.name.toLowerCase();
        return tokens.length === 0 || tokens.some((token) => name.includes(token) || token.includes(name));
      })
      .slice(0, 8)
      .map((entry) => ({ name: entry.item.name, quantity: entry.suggested_quantity, unit: entry.item.unit }));
    const text = stockMessage(supplier, lines);
    const result = await copyText(text);
    if (result.ok) {
      showToast('Pesan restock untuk ' + supplier.name + ' disalin.', 'success');
    } else {
      showToast(copyFailureMessage('pesan restock', result), 'error');
    }
  };

  return (
    <AdminShell
      active="vendors"
      title="Vendor & Bahan"
      actions={
        <Button variant="secondary" size="sm" onClick={() => void load()} loading={loading}>
          Segarkan
        </Button>
      }
    >
      {loading && suppliers.length === 0 ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState title="Gagal memuat vendor" description={error} onRetry={() => void load()} />
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:p-5">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--v2-text-accent)]">
              <Store aria-hidden="true" className="size-3.5" />
              Direktori pemasok
            </p>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">Bahan, kontak, dan toko online dalam satu kartu.</h2>
                <p className="mt-1 max-w-2xl text-sm text-[var(--v2-text-muted)]">
                  Cek siapa yang paling tepat waktu, bahan apa yang biasa dipasok, lalu kirim daftar restock lewat WhatsApp.
                </p>
              </div>
              <a href="/admin/pengadaan" className="oc-btn-neutral inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium">
                <PackageSearch className="size-3.5" /> Kelola PO & vendor
              </a>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <div className="rounded-lg border border-[var(--v2-border-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Vendor aktif</p>
                <p className="mt-1 font-mono text-lg font-semibold">{summary.active_suppliers}/{summary.suppliers}</p>
              </div>
              <div className="rounded-lg border border-[var(--v2-border-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">PO berjalan</p>
                <p className="mt-1 font-mono text-lg font-semibold">{summary.open_orders}</p>
                <p className="text-[10px] text-[var(--v2-text-muted)]">{rupiah(summary.open_value)}</p>
              </div>
              <div className="rounded-lg border border-[var(--v2-border-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Tepat waktu</p>
                <p className={cx('mt-1 font-mono text-lg font-semibold', (summary.on_time_percent ?? 0) >= 80 ? 'text-[var(--v2-success-fg)]' : '')}>
                  {summary.on_time_percent == null ? '—' : summary.on_time_percent + '%'}
                </p>
                <p className="text-[10px] text-[var(--v2-text-muted)]">{summary.overdue_orders} terlambat</p>
              </div>
              <div className="rounded-lg border border-[var(--v2-border-base)] p-3">
                <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Bahan perlu restock</p>
                <p className={cx('mt-1 font-mono text-lg font-semibold', restock.length > 0 ? 'text-[var(--v2-warning-fg)]' : '')}>{restock.length}</p>
                <p className="text-[10px] text-[var(--v2-text-muted)]">dari {inventory.length} item stok</p>
              </div>
            </div>
          </section>

          {restock.length > 0 && (
            <section className="rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-[var(--v2-warning-fg)]">
                <AlertTriangle className="size-3.5" /> Stok menipis
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {restock.slice(0, 8).map((entry) => (
                  <span key={entry.item.id} className="rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-bg-base)] px-2 py-0.5 font-mono text-[10px] text-[var(--v2-warning-fg)]">
                    {entry.item.name} · saran {entry.suggested_quantity} {entry.item.unit}
                  </span>
                ))}
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari vendor, bahan, kontak…" className="pl-8" aria-label="Cari vendor" />
            </div>
            <Select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="w-36" aria-label="Status vendor">
              <option value="aktif">Vendor aktif</option>
              <option value="semua">Semua vendor</option>
              <option value="nonaktif">Nonaktif</option>
            </Select>
            <span className="ml-auto font-mono text-[10px] text-[var(--v2-text-muted)]">{rows.length} vendor</span>
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada vendor" description="Tambahkan pemasok dari halaman Pengadaan untuk mulai mencatat bahan dan PO." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {rows.map((entry) => {
                const supplier = entry.supplier;
                const openOrders = orders.filter((order) => order.supplier_id === supplier.id && (order.status === 'draft' || order.status === 'dipesan'));
                const tokens = materialTokens(supplier.materials);
                const related = restock.filter((item) => tokens.some((token) => item.item.name.toLowerCase().includes(token))).slice(0, 4);
                return (
                  <article key={supplier.id} className={cx('rounded-lg border bg-[var(--v2-bg-base)] p-4', supplier.active ? 'border-[var(--v2-border-base)]' : 'border-dashed border-[var(--v2-border-base)] opacity-70')}>
                    <div className="flex items-start gap-3">
                      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] font-mono text-[11px] font-semibold text-[var(--v2-text-base)]">
                        {supplierInitials(supplier.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="truncate text-sm font-semibold">{supplier.name}</h2>
                          {!supplier.active && <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--v2-text-muted)]">NONAKTIF</span>}
                        </div>
                        <p className="truncate text-xs text-[var(--v2-text-muted)]">{supplier.contact_name || 'Tanpa kontak'}{Number.isFinite(supplier.lead_days) && supplier.lead_days > 0 ? ` · lead ${supplier.lead_days} hari` : ''}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <a href={waHref(supplier.wa, stockMessage(supplier, related.map((item) => ({ name: item.item.name, quantity: item.suggested_quantity, unit: item.item.unit }))))} target="_blank" rel="noreferrer" className="inline-flex size-8 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] text-[var(--v2-success-fg)] hover:bg-[var(--v2-success-bg)]" title="Chat WhatsApp">
                          <MessageCircle className="size-4" />
                        </a>
                        {supplier.shop_url && (
                          <a href={supplier.shop_url} target="_blank" rel="noreferrer" className="oc-btn-neutral inline-flex size-8 items-center justify-center rounded-[4px]" title="Buka toko online">
                            <ExternalLink className="size-4" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {tokens.length > 0 ? tokens.slice(0, 6).map((token) => (
                        <span key={token} className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--v2-text-muted)]">{token}</span>
                      )) : <span className="text-[11px] text-[var(--v2-text-muted)]">Bahan belum dicatat.</span>}
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--v2-border-base)] pt-2.5 text-center">
                      <div>
                        <dt className="font-mono text-[9px] uppercase text-[var(--v2-text-muted)]">Tepat waktu</dt>
                        <dd className="font-mono text-xs font-semibold">{entry.on_time_percent == null ? '—' : entry.on_time_percent + '%'}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[9px] uppercase text-[var(--v2-text-muted)]">Lead aktual</dt>
                        <dd className="font-mono text-xs font-semibold">{entry.avg_lead_days == null ? '—' : entry.avg_lead_days + ' hr'}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[9px] uppercase text-[var(--v2-text-muted)]">Nilai diterima</dt>
                        <dd className="font-mono text-xs font-semibold">{rupiah(entry.received_value)}</dd>
                      </div>
                    </dl>

                    {openOrders.length > 0 && (
                      <div className="mt-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-1.5">
                        <p className="flex items-center gap-1 font-mono text-[9px] uppercase text-[var(--v2-text-muted)]"><Truck className="size-3" /> PO berjalan</p>
                        {openOrders.slice(0, 2).map((order) => (
                          <p key={order.id} className="mt-0.5 truncate text-[11px]">{order.code} · {order.lines.length} bahan · {order.expected_at ? 'ETA ' + order.expected_at : 'tanpa ETA'}</p>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => void copyForVendor(supplier)}>
                        <Boxes className="size-3.5" /> Salin daftar restock
                      </Button>
                      {related.length > 0 && <span className="self-center text-[10px] text-[var(--v2-warning-fg)]">{related.length} bahan cocok</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
