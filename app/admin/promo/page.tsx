'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, RefreshCw, Trash2 } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { rupiah } from '../../../src/lib/format';
import type { PromoCode } from '../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminPromoPage() {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [message, setMessage] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'flat'>('percent');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/promos', { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as { promos?: PromoCode[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat promo (${res.status}).`);
      setPromos(json.promos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat promo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/admin/promos', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          type,
          value: Number(value) || 0,
          min_order: Number(minOrder) || 0,
          max_discount: null,
          active: true,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk membuat promo.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setCode('');
      setMessage('Kode promo berhasil dibuat.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat promo.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (promo: PromoCode) => {
    setBusyId(promo.id);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/admin/promos', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ id: promo.id, active: !promo.active }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengubah status promo.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui status promo.');
      setMessage(`Promo ${promo.code} ${!promo.active ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status promo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (promo: PromoCode) => {
    setBusyId(promo.id);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/admin/promos?id=${encodeURIComponent(promo.id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menghapus promo.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menghapus promo.');
      setMessage(`Promo ${promo.code} dihapus.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus promo.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <NextAdminShell title="Promo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Kode Promo &amp; Diskon
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {promos.length} kode promo · kelola kupon persen atau potongan nominal untuk checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      <form
        onSubmit={handleCreate}
        className="oc-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="KODE (mis. HEMAT10)"
          className="oc-input h-10 rounded-[4px] px-3 font-mono text-xs uppercase"
        />
        <Select
          aria-label="Tipe diskon"
          value={type}
          onChange={(e) => setType(e.target.value as 'percent' | 'flat')}
        >
          <option value="percent">Persen (%)</option>
          <option value="flat">Nominal (Rp)</option>
        </Select>
        <input
          type="number"
          min={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Nilai diskon"
          className="oc-input h-10 rounded-[4px] px-3 text-sm tabular-nums"
        />
        <input
          type="number"
          min={0}
          value={minOrder}
          onChange={(e) => setMinOrder(e.target.value)}
          placeholder="Min. belanja (Rp)"
          className="oc-input h-10 rounded-[4px] px-3 text-sm tabular-nums"
        />
        <button
          type="submit"
          disabled={saving}
          className="oc-btn oc-btn-contrast min-h-10 justify-center rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          Buat Promo
        </button>
      </form>

      {message && (
        <div
          role="status"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {message}
        </div>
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
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-3.5 py-2.5">Kode</th>
              <th className="px-3.5 py-2.5">Diskon</th>
              <th className="px-3.5 py-2.5">Min. Order</th>
              <th className="px-3.5 py-2.5">Terpakai</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-muted)]">
                  Memuat daftar promo…
                </td>
              </tr>
            ) : promos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-[var(--v2-text-faint)]">
                  Belum ada kode promo.
                </td>
              </tr>
            ) : (
              promos.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--v2-row-hover)]">
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-[var(--v2-text-base)]">
                    {p.code}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums">
                    {p.type === 'percent' ? `${p.value}%` : rupiah(p.value)}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums">{rupiah(p.min_order)}</td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums">{p.used_count}</td>
                  <td className="px-3.5 py-2.5">
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => void toggleActive(p)}
                      className={`inline-flex cursor-pointer rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] disabled:opacity-50 ${
                        p.active
                          ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                          : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)]'
                      }`}
                    >
                      {p.active ? 'AKTIF' : 'NONAKTIF'}
                    </button>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      aria-label={`Hapus ${p.code}`}
                      onClick={() => void handleDelete(p)}
                      className="oc-btn oc-btn-neutral inline-flex size-8 items-center justify-center rounded-[4px] text-[var(--v2-danger-fg)] disabled:opacity-50"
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
