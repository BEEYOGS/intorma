'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { rupiah } from '../../../src/lib/format';
import { slugifyId } from '../../../src/lib/slugify';
import type { Service, ServiceCategory } from '../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminLayananPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [catFilter, setCatFilter] = useState('semua');

  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('print');
  const [pricingModel, setPricingModel] = useState<'area' | 'fixed' | 'tiered' | 'custom'>('fixed');
  const [priceFrom, setPriceFrom] = useState('0');
  const [unit, setUnit] = useState('pcs');
  const [days, setDays] = useState('3');
  const [blurb, setBlurb] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/services', { headers: authHeaders() });
      const json = (await res.json().catch(() => ({}))) as { services?: Service[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setServices(json.services ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat layanan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => (catFilter === 'semua' ? services : services.filter((s) => s.category === catFilter)),
    [services, catFilter],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/admin/services', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          id: id.trim().toLowerCase(),
          name: name.trim(),
          category,
          pricing_model: pricingModel,
          price_from: Number(priceFrom) || 0,
          unit: unit.trim() || 'pcs',
          days: Number(days) || 3,
          blurb: blurb.trim(),
          active: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setMessage('Layanan berhasil ditambahkan.');
      setId('');
      setName('');
      setBlurb('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat layanan.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: Service) => {
    const res = await fetch(`/api/admin/services/${service.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ active: !service.active }),
    });
    if (res.ok) await load();
    else setError('Gagal memperbarui status layanan.');
  };

  const handleDelete = async (serviceId: string) => {
    const res = await fetch(`/api/admin/services/${serviceId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) await load();
    else setError('Gagal menghapus layanan.');
  };

  return (
    <NextAdminShell title="Layanan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manajemen Layanan</h1>
          <p className="text-xs text-[var(--text-muted)]">
            {services.length} layanan terdaftar · atur harga dasar, model hitung, dan status tampil.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Filter kategori"
            size="sm"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="w-40"
          >
            <option value="semua">Semua kategori</option>
            <option value="print">Cetak</option>
            <option value="design">Desain</option>
            <option value="other">Lainnya</option>
          </Select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      <form onSubmit={handleCreate} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input
          required
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="slug-id (mis. banner-roll)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs"
        />
        <input
          required
          value={name}
          onChange={(e) => {
            const nextName = e.target.value;
            setName(nextName);
            if (!id || id === slugifyId(name)) setId(slugifyId(nextName));
          }}
          placeholder="Nama layanan"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <Select aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)}>
          <option value="print">Cetak</option>
          <option value="design">Desain</option>
          <option value="other">Lainnya</option>
        </Select>
        <Select
          aria-label="Model harga"
          value={pricingModel}
          onChange={(e) => setPricingModel(e.target.value as typeof pricingModel)}
        >
          <option value="fixed">Tetap (fixed)</option>
          <option value="area">Meteran (area)</option>
          <option value="tiered">Grosir (tiered)</option>
          <option value="custom">Kustom</option>
        </Select>
        <input
          type="number"
          min={0}
          value={priceFrom}
          onChange={(e) => setPriceFrom(e.target.value)}
          placeholder="Harga mulai (Rp)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder="Satuan (pcs / m²)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <input
          type="number"
          min={1}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          placeholder="Estimasi hari"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          {saving ? 'Menyimpan…' : 'Tambah Layanan'}
        </button>
        <input
          value={blurb}
          onChange={(e) => setBlurb(e.target.value)}
          placeholder="Deskripsi singkat layanan (opsional)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm sm:col-span-2 lg:col-span-4"
        />
      </form>

      {message && <p className="text-xs text-[var(--success-fg)]">{message}</p>}
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Layanan</th>
              <th className="px-3 py-2.5">Kategori</th>
              <th className="px-3 py-2.5">Model</th>
              <th className="px-3 py-2.5">Harga mulai</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {filtered.map((s) => (
              <tr key={s.id}>
                <td className="px-3 py-2.5">
                  <p className="font-medium text-[var(--text-primary)]">{s.name}</p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">{s.id}</p>
                </td>
                <td className="px-3 py-2.5 capitalize">{s.category}</td>
                <td className="px-3 py-2.5 font-mono">{s.pricing_model}</td>
                <td className="px-3 py-2.5 tabular-nums">{rupiah(s.price_from)}</td>
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleActive(s)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
                      s.active
                        ? 'border-[var(--success)]/40 bg-[var(--success)]/15 text-[var(--success-fg)]'
                        : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {s.active ? 'AKTIF' : 'NONAKTIF'}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    aria-label={`Hapus ${s.name}`}
                    onClick={() => void handleDelete(s.id)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border)] text-[var(--danger-fg)] hover:bg-[var(--surface-hover)]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </NextAdminShell>
  );
}
