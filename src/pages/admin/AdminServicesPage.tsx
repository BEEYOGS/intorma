import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, Pencil, Plus, Search, Trash2, X } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { useApp } from '../../lib/router';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';
import { priceLabel } from '../../lib/pricing';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { PriceSimulator } from '../../components/admin/PriceSimulator';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { PricingAuditResult, PricingMode, Service, ServiceCategory } from '../../lib/types';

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
  const [pricingAudit, setPricingAudit] = useState<PricingAuditResult | null>(null);
  const [simulatorServiceId, setSimulatorServiceId] = useState<string | null>(null);

  const services = data?.services ?? [];

  const refreshPricingAudit = useCallback(async () => {
    try {
      setPricingAudit(await api.pricingAudit());
    } catch {
      // Audit bersifat bantuan; kegagalan memuat tidak boleh menghalangi CRUD layanan.
      setPricingAudit(null);
    }
  }, []);

  useEffect(() => {
    if (data?.services) void refreshPricingAudit();
  }, [data?.services, refreshPricingAudit]);

  useEffect(() => {
    if (!modalOpen && !inspectService && simulatorServiceId === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setInspectService(null);
        setSimulatorServiceId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, inspectService, simulatorServiceId]);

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
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSimulatorServiceId(services[0]?.id ?? '')}
            disabled={services.length === 0}
          >
            <Calculator className="size-3.5" />
            Simulator Harga
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="size-3.5" />
            Tambah Layanan
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Summary Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-border-base)]">
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Total Layanan</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {services.length}
            </p>
          </div>
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Aktif di Katalog</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
              {activeCount}
            </p>
          </div>
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Kategori Desain</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {services.filter((s) => s.category === 'design').length}
            </p>
          </div>
          <div className="bg-[var(--v2-bg-base)] p-4">
            <p className="text-xs text-[var(--v2-text-muted)]">Kategori Cetak</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {services.filter((s) => s.category === 'print').length}
            </p>
          </div>
        </section>

        {/* Audit konfigurasi harga — temuan dihitung server dari data terbaru. */}
        {pricingAudit && (pricingAudit.warnings?.length ?? 0) > 0 && (
          <section className="rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-[var(--v2-warning-fg)]"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--v2-text-base)]">
                  Audit harga: {pricingAudit.warnings.length} temuan pada {pricingAudit.checked} layanan
                </p>
                <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">
                  {pricingAudit.errors > 0
                    ? `${pricingAudit.errors} konfigurasi perlu diperbaiki agar harga di katalog dan invoice konsisten.`
                    : 'Tidak ada konfigurasi yang memblokir; periksa catatan harga sebelum publikasi.'}
                </p>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {pricingAudit.warnings.slice(0, 6).map((warning) => (
                <li key={`${warning.service_id}-${warning.code}-${warning.message}`}>
                  <button
                    type="button"
                    onClick={() => setSimulatorServiceId(warning.service_id)}
                    className="flex w-full flex-wrap items-center gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-left text-xs text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] cursor-pointer"
                  >
                    <span
                      className={`shrink-0 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                        warning.level === 'error'
                          ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                          : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                      }`}
                    >
                      {warning.level === 'error' ? 'Error' : 'Catatan'}
                    </span>
                    <span className="font-medium text-[var(--v2-text-base)]">{warning.service_name}</span>
                    <span className="min-w-0">{warning.message}</span>
                  </button>
                </li>
              ))}
            </ul>
            {pricingAudit.warnings.length > 6 && (
              <p className="mt-2 text-[11px] text-[var(--v2-text-muted)]">
                +{pricingAudit.warnings.length - 6} temuan lain — buka simulator per layanan untuk memeriksa detailnya.
              </p>
            )}
          </section>
        )}

        {/* Search & Filter Toolbar */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1 w-fit max-w-full overflow-x-auto">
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
                className={`rounded-[4px] px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  catFilter === tab.id
                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--v2-text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau slug layanan..."
              className="h-9 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] pl-8 pr-3 text-xs text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-muted)] focus:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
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
                  className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">
                          {svc.name}
                        </h3>
                        <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                          · {categoryLabel(svc.category)}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--v2-text-muted)] truncate">
                        {svc.id} · {pricingModeLabel(svc.pricing_model)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(svc)}
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                        svc.active
                          ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                          : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)]'
                      }`}
                    >
                      {svc.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>

                  {svc.blurb && (
                    <p className="text-xs text-[var(--v2-text-muted)] line-clamp-2">
                      {svc.blurb}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--v2-border-base)] pt-2.5 text-xs">
                    <div>
                      <p className="text-[10px] text-[var(--v2-text-muted)]">Tarif Dasar</p>
                      <p className="font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
                        {priceLabel(svc)}
                      </p>
                      {svc.min_price > 0 && (
                        <p className="font-mono text-[10px] text-[var(--v2-text-muted)] tabular-nums">
                          Min {rupiah(svc.min_price)}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-[var(--v2-text-muted)]">Estimasi &amp; Opsi</p>
                      <p className="font-mono font-medium tabular-nums text-[var(--v2-text-muted)]">
                        {svc.days} hari
                      </p>
                      {svc.option_groups.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setInspectService(svc)}
                          className="mt-0.5 text-[11px] font-medium text-[var(--v2-text-accent)] underline underline-offset-4 cursor-pointer"
                        >
                          {svc.option_groups.length} grup opsi
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--v2-text-muted)]">Standar</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--v2-border-base)]">
                    <button
                      type="button"
                      onClick={() => openEdit(svc)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(svc)}
                      aria-label={`Hapus ${svc.name}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--v2-border-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)] cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--v2-border-base)] text-[11px] font-medium text-[var(--v2-text-muted)]">
                    <th className="py-3 px-4 whitespace-nowrap">Layanan</th>
                    <th className="py-3 px-4 whitespace-nowrap">Kategori &amp; Model</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarif</th>
                    <th className="py-3 px-4 whitespace-nowrap">Estimasi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Opsi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--v2-border-base)] text-sm">
                  {filtered.map((svc) => (
                    <tr
                      key={svc.id}
                      className="hover:bg-[var(--v2-bg-layer-02)] transition-colors"
                    >
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-[var(--v2-text-base)]">{svc.name}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--v2-text-muted)]">{svc.id}</p>
                        <p className="mt-1 text-xs text-[var(--v2-text-muted)] line-clamp-1">{svc.blurb}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <p className="font-medium text-[var(--v2-text-base)]">
                          {categoryLabel(svc.category)}
                        </p>
                        <p className="text-[var(--v2-text-muted)]">{pricingModeLabel(svc.pricing_model)}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium tabular-nums text-[var(--v2-text-base)]">
                          {priceLabel(svc)}
                        </p>
                        {svc.min_price > 0 && (
                          <p className="font-mono text-[11px] text-[var(--v2-text-muted)] tabular-nums">
                            Min {rupiah(svc.min_price)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[var(--v2-text-muted)] tabular-nums">
                        {svc.days} hari
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {svc.option_groups.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setInspectService(svc)}
                            className="text-xs font-medium text-[var(--v2-text-muted)] underline decoration-[var(--v2-border-strong)] underline-offset-4 hover:text-[var(--v2-text-base)] cursor-pointer"
                          >
                            {svc.option_groups.length} grup opsi
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--v2-text-muted)]">Standar</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(svc)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                            svc.active
                              ? 'text-[var(--v2-success-fg)]'
                              : 'text-[var(--v2-text-muted)]'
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
                            className="rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(svc)}
                            aria-label={`Hapus ${svc.name}`}
                            className="rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-danger-bg)] hover:text-[var(--v2-danger-fg)] cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 shadow-[var(--v2-elevation-floating)]">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--v2-border-base)] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--v2-text-base)]">
                  {editingService ? `Edit: ${editingService.name}` : 'Tambah Layanan Baru'}
                </h2>
                <p className="text-xs text-[var(--v2-text-muted)]">
                  Perubahan langsung diterapkan ke katalog dan kalkulator harga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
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
                    type="text"
                    inputMode="numeric"
                    value={formatIdInput(form.price_from)}
                    onChange={(e) => setForm({ ...form, price_from: digitsOnly(e.target.value) })}
                    className="font-mono"
                  />
                </FormField>
                <FormField id="svc-min-price" label="Harga Minimum (Rp)">
                  <Input
                    id="svc-min-price"
                    type="text"
                    inputMode="numeric"
                    value={formatIdInput(form.min_price)}
                    onChange={(e) => setForm({ ...form, min_price: digitsOnly(e.target.value) })}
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
                <label className="inline-flex items-center gap-2 text-sm text-[var(--v2-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requires_file}
                    onChange={(e) => setForm({ ...form, requires_file: e.target.checked })}
                  />
                  Wajib lampirkan tautan file siap cetak
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[var(--v2-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  Tampilkan di katalog publik
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--v2-border-base)] pt-4">
                <Button variant="secondary" size="md" comfort-target type="button" onClick={() => setModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" size="md" comfort-target loading={saving}>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectService(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 shadow-[var(--v2-elevation-floating)]">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--v2-border-base)] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--v2-text-base)]">
                  Opsi Varian — {inspectService.name}
                </h2>
                <p className="text-xs text-[var(--v2-text-muted)]">
                  Konfigurasi grup opsi yang dihitung otomatis di kalkulator dan form order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectService(null)}
                className="rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {inspectService.option_groups.map((grp) => (
                <div
                  key={grp.code}
                  className="rounded-md border border-[var(--v2-border-base)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-[var(--v2-text-base)]">
                      {grp.label}
                    </h3>
                    <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                      {grp.select_type === 'single' ? 'Pilih satu' : 'Multi pilih'}
                    </span>
                  </div>
                  <div className="mt-2.5 divide-y divide-[var(--v2-border-base)] text-xs">
                    {grp.options.map((opt) => (
                      <div key={opt.code} className="flex items-center justify-between py-2">
                        <span className="text-[var(--v2-text-muted)]">
                          {opt.label}
                          {opt.is_default && (
                            <span className="ml-2 text-[11px] text-[var(--v2-text-muted)]">(Default)</span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--v2-text-base)]">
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
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (inspectService) setSimulatorServiceId(inspectService.id);
                }}
              >
                <Calculator className="size-3.5" />
                Simulasikan Harga
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setInspectService(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {simulatorServiceId !== null && (
        <PriceSimulator
          services={services}
          initialServiceId={simulatorServiceId || undefined}
          onClose={() => setSimulatorServiceId(null)}
        />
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
