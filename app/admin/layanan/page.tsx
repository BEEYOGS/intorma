'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
  const [unauthorized, setUnauthorized] = useState(false);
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
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/services', { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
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
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang terlebih dahulu.');
      }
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
    setError('');
    try {
      const res = await fetch(`/api/admin/services/${service.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ active: !service.active }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        setError('Sesi admin berakhir. Masuk ulang terlebih dahulu.');
        return;
      }
      if (res.ok) await load();
      else setError(`Gagal memperbarui status layanan (${res.status}).`);
    } catch {
      setError('Gagal terhubung ke server saat memperbarui layanan.');
    }
  };

  const handleDelete = async (serviceId: string) => {
    setError('');
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        setError('Sesi admin berakhir. Masuk ulang terlebih dahulu.');
        return;
      }
      if (res.ok) await load();
      else setError(`Gagal menghapus layanan (${res.status}).`);
    } catch {
      setError('Gagal terhubung ke server saat menghapus layanan.');
    }
  };

  return (
    <NextAdminShell title="Layanan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Manajemen Layanan
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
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
            className="oc-btn oc-btn-neutral min-h-8 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
        </div>
      </div>

      <form onSubmit={handleCreate} className="oc-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input
          required
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="slug-id (mis. banner-roll)"
          className="oc-input h-10 rounded-[4px] px-3 font-mono text-xs"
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
          className="oc-input h-10 rounded-[4px] px-3 text-sm"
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
          className="oc-input h-10 rounded-[4px] px-3 text-sm tabular-nums"
        />
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder="Satuan (pcs / m²)"
          className="oc-input h-10 rounded-[4px] px-3 text-sm"
        />
        <input
          type="number"
          min={1}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          placeholder="Estimasi hari"
          className="oc-input h-10 rounded-[4px] px-3 text-sm tabular-nums"
        />
        <button
          type="submit"
          disabled={saving}
          className="oc-btn oc-btn-primary h-10 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          {saving ? 'Menyimpan…' : 'Tambah Layanan'}
        </button>
        <input
          value={blurb}
          onChange={(e) => setBlurb(e.target.value)}
          placeholder="Deskripsi singkat layanan (opsional)"
          className="oc-input h-10 rounded-[4px] px-3 text-sm sm:col-span-2 lg:col-span-4"
        />
      </form>

      {message && (
        <p
          role="status"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {message}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-3.5 py-2.5">Layanan</th>
              <th className="px-3.5 py-2.5">Kategori</th>
              <th className="px-3.5 py-2.5">Model</th>
              <th className="px-3.5 py-2.5">Harga mulai</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                  Memuat daftar layanan…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                  Tidak ada layanan pada kategori ini.
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--v2-row-hover)]">
                  <td className="px-3.5 py-2.5">
                    <p className="font-medium text-[var(--v2-text-base)]">{s.name}</p>
                    <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">{s.id}</p>
                  </td>
                  <td className="px-3.5 py-2.5 capitalize">{s.category}</td>
                  <td className="px-3.5 py-2.5 font-mono">{s.pricing_model}</td>
                  <td className="px-3.5 py-2.5 tabular-nums">{rupiah(s.price_from)}</td>
                  <td className="px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => void toggleActive(s)}
                      className={`cursor-pointer rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] ${
                        s.active
                          ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                          : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)]'
                      }`}
                    >
                      {s.active ? 'AKTIF' : 'NONAKTIF'}
                    </button>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Hapus ${s.name}`}
                      onClick={() => void handleDelete(s.id)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]/50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </NextAdminShell>
  );
}
