import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { rupiah } from '../../lib/format';
import { priceLabel } from '../../lib/pricing';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { PricingMode, Service, ServiceCategory } from '../../lib/types';

type CategoryFilter = 'all' | ServiceCategory;

interface ServiceFormState {
  id: string;
  name: string;
  blurb: string;
  category: ServiceCategory;
  pricing_model: PricingMode;
  unit_label: string;
  price_from: string;
  min_price: string;
  days: string;
  price_note: string;
  requires_file: boolean;
  active: boolean;
}

const EMPTY_FORM: ServiceFormState = {
  id: '',
  name: '',
  blurb: '',
  category: 'design',
  pricing_model: 'flat',
  unit_label: 'paket',
  price_from: '150000',
  min_price: '150000',
  days: '3',
  price_note: '',
  requires_file: false,
  active: true,
};

function categoryLabel(cat: ServiceCategory) {
  if (cat === 'design') return 'Desain';
  if (cat === 'print') return 'Cetak';
  return 'Lainnya';
}

function pricingModeLabel(mode: PricingMode) {
  if (mode === 'area') return 'Per m² (Area)';
  if (mode === 'per_unit') return 'Per Unit';
  return 'Flat / Paket';
}

export function AdminServicesPage() {
  const { data, loading, error, reload } = useAdminData();
  const { refreshBootstrap } = useApp();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [inspectService, setInspectService] = useState<Service | null>(null);

  const services = data?.services ?? [];

  useEffect(() => {
    if (!modalOpen && !inspectService) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setInspectService(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, inspectService]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (catFilter !== 'all' && s.category !== catFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.id} ${s.blurb}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [services, catFilter, query]);

  const openCreate = () => {
    setEditingService(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (svc: Service) => {
    setEditingService(svc);
    setForm({
      id: svc.id,
      name: svc.name,
      blurb: svc.blurb,
      category: svc.category,
      pricing_model: svc.pricing_model,
      unit_label: svc.unit_label || '',
      price_from: String(svc.price_from),
      min_price: String(svc.min_price),
      days: String(svc.days),
      price_note: svc.price_note || '',
      requires_file: svc.requires_file,
      active: svc.active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Nama layanan wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        id: form.id.trim() || undefined,
        name: form.name.trim(),
        blurb: form.blurb.trim(),
        category: form.category,
        pricing_model: form.pricing_model,
        unit_label: form.unit_label.trim(),
        price_from: Number(form.price_from) || 0,
        min_price: Number(form.min_price) || 0,
        days: Math.max(1, Number(form.days) || 1),
        price_note: form.price_note.trim(),
        requires_file: form.requires_file,
        active: form.active,
      };
      if (editingService) {
        await api.adminUpdateService(editingService.id, payload);
        showToast(`Layanan ${payload.name} diperbarui.`, 'success');
      } else {
        await api.adminCreateService(payload);
        showToast(`Layanan ${payload.name} ditambahkan.`, 'success');
      }
      setModalOpen(false);
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan layanan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (svc: Service) => {
    try {
      await api.adminUpdateService(svc.id, { active: !svc.active });
      showToast(`${svc.name} ${!svc.active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success');
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status layanan.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteService(deleteTarget.id);
      showToast(`Layanan ${deleteTarget.name} dihapus.`, 'success');
      setDeleteTarget(null);
      await Promise.all([reload(), refreshBootstrap()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus layanan.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = services.filter((s) => s.active).length;

  return (
    <AdminShell
      active="services"
      title="Layanan & Harga"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="size-3.5" />
          Tambah Layanan
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Summary Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Total Layanan</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {services.length}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Aktif di Katalog</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {activeCount}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Kategori Desain</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {services.filter((s) => s.category === 'design').length}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Kategori Cetak</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {services.filter((s) => s.category === 'print').length}
            </p>
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1 w-fit max-w-full overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'design', label: 'Desain' },
                { id: 'print', label: 'Cetak' },
                { id: 'other', label: 'Lainnya' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatFilter(tab.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  catFilter === tab.id
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau slug layanan..."
              className="h-9 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
            />
          </div>
        </section>

        {/* Mobile Cards + Desktop Table */}
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : error ? (
          <ErrorState description={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada layanan cocok"
            description="Ubah filter kategori atau kata kunci pencarian, atau tambahkan layanan baru."
            actionLabel="Tambah Layanan"
            onAction={openCreate}
          />
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {filtered.map((svc) => (
                <article
                  key={svc.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {svc.name}
                        </h3>
                        <span className="rounded border border-zinc-200 dark:border-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                          {categoryLabel(svc.category)}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-500 truncate">
                        {svc.id} · {pricingModeLabel(svc.pricing_model)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(svc)}
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        svc.active
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'border-zinc-300 dark:border-zinc-700 text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {svc.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>

                  {svc.blurb && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                      {svc.blurb}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 px-3 py-2 text-xs">
                    <div>
                      <p className="text-[10px] text-zinc-500">Tarif Dasar</p>
                      <p className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                        {priceLabel(svc)}
                      </p>
                      {svc.min_price > 0 && (
                        <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                          Min {rupiah(svc.min_price)}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-zinc-500">Estimasi & Opsi</p>
                      <p className="font-mono font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
                        {svc.days} hari
                      </p>
                      {svc.option_groups.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setInspectService(svc)}
                          className="mt-0.5 text-[11px] font-medium text-[#0070f3] underline underline-offset-4 cursor-pointer"
                        >
                          {svc.option_groups.length} grup opsi
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400">Standar</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-900">
                    <button
                      type="button"
                      onClick={() => openEdit(svc)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(svc)}
                      aria-label={`Hapus ${svc.name}`}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500">
                    <th className="py-3 px-4 whitespace-nowrap">Layanan</th>
                    <th className="py-3 px-4 whitespace-nowrap">Kategori & Model</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarif</th>
                    <th className="py-3 px-4 whitespace-nowrap">Estimasi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Opsi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                  {filtered.map((svc) => (
                    <tr
                      key={svc.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                    >
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-zinc-950 dark:text-zinc-50">{svc.name}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">{svc.id}</p>
                        <p className="mt-1 text-xs text-zinc-500 line-clamp-1">{svc.blurb}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          {categoryLabel(svc.category)}
                        </p>
                        <p className="text-zinc-500">{pricingModeLabel(svc.pricing_model)}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium tabular-nums text-zinc-950 dark:text-zinc-50">
                          {priceLabel(svc)}
                        </p>
                        {svc.min_price > 0 && (
                          <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                            Min {rupiah(svc.min_price)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums">
                        {svc.days} hari
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {svc.option_groups.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setInspectService(svc)}
                            className="text-xs font-medium text-zinc-700 dark:text-zinc-300 underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                          >
                            {svc.option_groups.length} grup opsi
                          </button>
                        ) : (
                          <span className="text-xs text-zinc-400">Standar</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(svc)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                            svc.active
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-400 dark:text-zinc-500'
                          }`}
                        >
                          {svc.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(svc)}
                            aria-label={`Edit ${svc.name}`}
                            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(svc)}
                            aria-label={`Hapus ${svc.name}`}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  {editingService ? `Edit: ${editingService.name}` : 'Tambah Layanan Baru'}
                </h2>
                <p className="text-xs text-zinc-500">
                  Perubahan langsung diterapkan ke katalog dan kalkulator harga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField id="svc-name" label="Nama Layanan" required>
                  <Input
                    id="svc-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Desain Kemasan"
                    required
                  />
                </FormField>
                <FormField id="svc-id" label="Slug ID" hint={editingService ? 'ID permanen' : 'Opsional'}>
                  <Input
                    id="svc-id"
                    value={form.id}
                    disabled={Boolean(editingService)}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    placeholder="desain-kemasan"
                    className="font-mono"
                  />
                </FormField>
              </div>

              <FormField id="svc-blurb" label="Deskripsi Singkat">
                <Textarea
                  id="svc-blurb"
                  rows={2}
                  value={form.blurb}
                  onChange={(e) => setForm({ ...form, blurb: e.target.value })}
                  placeholder="Penjelasan ringkas cakupan layanan dan hasil akhir..."
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField id="svc-cat" label="Kategori">
                  <Select
                    id="svc-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ServiceCategory })
                    }
                  >
                    <option value="design">Desain</option>
                    <option value="print">Cetak</option>
                    <option value="other">Lainnya</option>
                  </Select>
                </FormField>
                <FormField id="svc-model" label="Model Tarif">
                  <Select
                    id="svc-model"
                    value={form.pricing_model}
                    onChange={(e) =>
                      setForm({ ...form, pricing_model: e.target.value as PricingMode })
                    }
                  >
                    <option value="flat">Flat / Paket</option>
                    <option value="per_unit">Per Unit</option>
                    <option value="area">Area (m²)</option>
                  </Select>
                </FormField>
                <FormField id="svc-unit" label="Satuan Unit">
                  <Input
                    id="svc-unit"
                    value={form.unit_label}
                    onChange={(e) => setForm({ ...form, unit_label: e.target.value })}
                    placeholder="paket / pcs / m²"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField id="svc-price" label="Tarif Dasar (Rp)">
                  <Input
                    id="svc-price"
                    type="number"
                    min={0}
                    value={form.price_from}
                    onChange={(e) => setForm({ ...form, price_from: e.target.value })}
                    className="font-mono"
                  />
                </FormField>
                <FormField id="svc-min-price" label="Harga Minimum (Rp)">
                  <Input
                    id="svc-min-price"
                    type="number"
                    min={0}
                    value={form.min_price}
                    onChange={(e) => setForm({ ...form, min_price: e.target.value })}
                    className="font-mono"
                  />
                </FormField>
                <FormField id="svc-days" label="Estimasi (Hari)">
                  <Input
                    id="svc-days"
                    type="number"
                    min={1}
                    value={form.days}
                    onChange={(e) => setForm({ ...form, days: e.target.value })}
                    className="font-mono"
                  />
                </FormField>
              </div>

              <FormField id="svc-note" label="Catatan Harga (Opsional)">
                <Input
                  id="svc-note"
                  value={form.price_note}
                  onChange={(e) => setForm({ ...form, price_note: e.target.value })}
                  placeholder="Misal: Minimal order 100 pcs"
                />
              </FormField>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requires_file}
                    onChange={(e) => setForm({ ...form, requires_file: e.target.checked })}
                    className="size-4 rounded border-zinc-300 dark:border-zinc-700"
                  />
                  Wajib lampirkan tautan file siap cetak
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="size-4 rounded border-zinc-300 dark:border-zinc-700"
                  />
                  Tampilkan di katalog publik
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" loading={saving}>
                  {editingService ? 'Simpan Perubahan' : 'Buat Layanan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Option Groups Modal */}
      {inspectService && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectService(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  Opsi Varian — {inspectService.name}
                </h2>
                <p className="text-xs text-zinc-500">
                  Konfigurasi grup opsi yang dihitung otomatis di kalkulator dan form order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectService(null)}
                className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {inspectService.option_groups.map((grp) => (
                <div
                  key={grp.code}
                  className="rounded-md border border-zinc-200 dark:border-zinc-800 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                      {grp.label}
                    </h3>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {grp.select_type === 'single' ? 'Pilih satu' : 'Multi pilih'}
                    </span>
                  </div>
                  <div className="mt-2.5 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                    {grp.options.map((opt) => (
                      <div key={opt.code} className="flex items-center justify-between py-2">
                        <span className="text-zinc-700 dark:text-zinc-300">
                          {opt.label}
                          {opt.is_default && (
                            <span className="ml-2 text-[11px] text-zinc-400">(Default)</span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {opt.price_delta === 0
                            ? 'Termasuk'
                            : `+${rupiah(opt.price_delta)}/${opt.delta_basis === 'unit' ? 'unit' : 'order'}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setInspectService(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Hapus layanan ${deleteTarget?.name ?? ''}?`}
        description="Layanan yang dihapus tidak lagi muncul di katalog dan kalkulator. Pesanan lama tetap menyimpan snapshot harga sebelumnya."
        confirmLabel="Hapus Layanan"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminShell>
  );
}
