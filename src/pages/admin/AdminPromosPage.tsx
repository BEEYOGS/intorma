import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { PromoCode } from '../../lib/types';

export function AdminPromosPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('100000');
  const [maxDiscount, setMaxDiscount] = useState('50000');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PromoCode | null>(null);
  const [deleting, setDeleting] = useState(false);

  const promos = data?.promos ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 3) {
      showToast('Kode promo minimal 3 karakter.', 'error');
      return;
    }
    setCreating(true);
    try {
      await api.adminCreatePromo({
        code: code.trim().toUpperCase(),
        description: description.trim(),
        type,
        value: Number(value) || 10,
        min_order: Number(minOrder) || 0,
        max_discount: maxDiscount ? Number(maxDiscount) : null,
      });
      showToast(`Promo ${code.trim().toUpperCase()} dibuat.`, 'success');
      setCode('');
      setDescription('');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat promo.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (promo: PromoCode) => {
    try {
      await api.adminUpdatePromo(promo.id, { active: !promo.active });
      showToast(`${promo.code} ${!promo.active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui promo.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeletePromo(deleteTarget.id);
      showToast(`Promo ${deleteTarget.code} dihapus.`, 'success');
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus promo.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminShell active="promos" title="Kode Promo">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Promo Form */}
        <section className="lg:col-span-5 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Buat Promo Baru</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Kode langsung valid pada kalkulator dan halaman pemesanan pelanggan.
          </p>

          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField id="promo-code" label="Kode Promo" required>
                <Input
                  id="promo-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="PROMO20"
                  className="font-mono uppercase"
                  required
                />
              </FormField>
              <FormField id="promo-type" label="Tipe Potongan">
                <Select
                  id="promo-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as 'percent' | 'fixed')}
                >
                  <option value="percent">Persentase (%)</option>
                  <option value="fixed">Nominal Tetap (Rp)</option>
                </Select>
              </FormField>
            </div>

            <FormField id="promo-desc" label="Deskripsi">
              <Input
                id="promo-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Diskon 10% untuk semua order cetak"
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                id="promo-value"
                label={type === 'percent' ? 'Nilai (%)' : 'Nominal (Rp)'}
              >
                <Input
                  id="promo-value"
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(value)}
                  onChange={(e) => setValue(digitsOnly(e.target.value))}
                  className="font-mono"
                />
              </FormField>
              <FormField id="promo-min" label="Min Order (Rp)">
                <Input
                  id="promo-min"
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(minOrder)}
                  onChange={(e) => setMinOrder(digitsOnly(e.target.value))}
                  className="font-mono"
                />
              </FormField>
              <FormField id="promo-max" label="Maks Diskon">
                <Input
                  id="promo-max"
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(maxDiscount)}
                  onChange={(e) => setMaxDiscount(digitsOnly(e.target.value))}
                  placeholder="Opsional"
                  className="font-mono"
                />
              </FormField>
            </div>

            <Button type="submit" loading={creating} className="w-full">
              <Plus className="size-3.5" />
              Simpan Kode Promo
            </Button>
          </form>
        </section>

        {/* Promo Table */}
        <section className="lg:col-span-7">
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <ErrorState description={error} onRetry={reload} />
          ) : promos.length === 0 ? (
            <EmptyState
              title="Belum ada kode promo"
              description="Buat kode promo pertama Anda menggunakan formulir di samping."
            />
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="md:hidden space-y-2.5">
                {promos.map((p) => (
                  <article
                    key={p.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                          {p.code}
                        </p>
                        {p.description && (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{p.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggle(p)}
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          p.active
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-[var(--border)] text-[var(--text-muted)]'
                        }`}
                      >
                        {p.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                      <div>
                        <p className="text-[10px] text-[var(--text-muted)]">Potongan</p>
                        <p className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {p.type === 'percent' ? `${p.value}%` : rupiah(p.value)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[var(--text-muted)]">Min Order</p>
                        <p className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {rupiah(p.min_order)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-[var(--text-muted)]">Dipakai</p>
                        <p className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {p.used_count}x
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                      <span>
                        {p.max_discount ? `Maks diskon ${rupiah(p.max_discount)}` : 'Tanpa batas diskon'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Hapus ${p.code}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-medium text-[var(--text-muted)]">
                      <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                      <th className="py-3 px-4 whitespace-nowrap">Potongan</th>
                      <th className="py-3 px-4 whitespace-nowrap">Syarat</th>
                      <th className="py-3 px-4 whitespace-nowrap">Dipakai</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-sm">
                    {promos.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-mono font-semibold text-[var(--text-primary)]">
                            {p.code}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">{p.description}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-primary)]">
                          {p.type === 'percent' ? `${p.value}%` : rupiah(p.value)}
                          {p.max_discount ? (
                            <span className="block text-[11px] text-[var(--text-muted)]">
                              maks {rupiah(p.max_discount)}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          Min {rupiah(p.min_order)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {p.used_count}x
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggle(p)}
                            className={`text-xs font-medium cursor-pointer ${
                              p.active
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {p.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Hapus ${p.code}`}
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Hapus promo ${deleteTarget?.code ?? ''}?`}
        description="Pelanggan tidak akan lagi bisa menggunakan kode promo ini pada pesanan baru."
        confirmLabel="Hapus Promo"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminShell>
  );
}
