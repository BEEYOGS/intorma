'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from '../../../src/components/ui/d2-icons';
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
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'flat'>('percent');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('0');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/admin/promos', { headers: authHeaders() });
      const json = (await res.json().catch(() => ({}))) as { promos?: PromoCode[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setPromos(json.promos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat promo.');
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
    const res = await fetch('/api/admin/promos', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ id: promo.id, active: !promo.active }),
    });
    if (res.ok) await load();
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/promos?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) await load();
  };

  return (
    <NextAdminShell title="Promo">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kode Promo &amp; Diskon</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Kelola kupon persen atau potongan nominal untuk checkout pelanggan.
        </p>
      </div>

      <form onSubmit={handleCreate} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="KODE (mis. HEMAT10)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs uppercase"
        />
        <Select aria-label="Tipe diskon" value={type} onChange={(e) => setType(e.target.value as 'percent' | 'flat')}>
          <option value="percent">Persen (%)</option>
          <option value="flat">Nominal (Rp)</option>
        </Select>
        <input
          type="number"
          min={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Nilai diskon"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <input
          type="number"
          min={0}
          value={minOrder}
          onChange={(e) => setMinOrder(e.target.value)}
          placeholder="Min. belanja (Rp)"
          className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          Buat Promo
        </button>
      </form>

      {message && <p className="text-xs text-[var(--success-fg)]">{message}</p>}
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Kode</th>
              <th className="px-3 py-2.5">Diskon</th>
              <th className="px-3 py-2.5">Min. Order</th>
              <th className="px-3 py-2.5">Terpakai</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {promos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  Belum ada kode promo.
                </td>
              </tr>
            ) : (
              promos.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2.5 font-mono font-semibold">{p.code}</td>
                  <td className="px-3 py-2.5 tabular-nums">
                    {p.type === 'percent' ? `${p.value}%` : rupiah(p.value)}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{rupiah(p.min_order)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{p.used_count}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => void toggleActive(p)}
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
                        p.active
                          ? 'border-[var(--success)]/40 bg-[var(--success)]/15 text-[var(--success-fg)]'
                          : 'border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {p.active ? 'AKTIF' : 'NONAKTIF'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Hapus ${p.code}`}
                      onClick={() => void handleDelete(p.id)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border)] text-[var(--danger-fg)] hover:bg-[var(--surface-hover)]"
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
