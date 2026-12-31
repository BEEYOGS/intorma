'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MessageSquare, Search } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { Select } from '../../src/components/ui/Input';
import { rupiah, tanggalJam } from '../../src/lib/format';
import type { Order } from '../../src/lib/types';

export default function PortalPage() {
  const [wa, setWa] = useState('');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const handleLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/portal/orders', {
        headers: { 'x-customer-wa': wa.trim() },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.');
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    if (!orders) return [];
    if (statusFilter === 'all') return orders;
    if (statusFilter === 'done') return orders.filter((o) => o.status === 'selesai');
    if (statusFilter === 'unpaid') return orders.filter((o) => !o.paid && o.status !== 'batal');
    return orders.filter((o) => o.status !== 'selesai' && o.status !== 'batal');
  }, [orders, statusFilter]);

  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
              Portal pelanggan
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Riwayat pesanan Anda</h1>
          </div>
          <Link
            href="/pesan"
            className="oc-btn-neutral inline-flex min-h-11 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Chat Studio
          </Link>
        </div>

        <form onSubmit={handleLoad} className="oc-card flex flex-wrap gap-2 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--v2-text-faint)]" aria-hidden="true" />
            <input
              required
              aria-label="Nomor WhatsApp pemesan"
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="Nomor WhatsApp pemesan (mis. 0812...)"
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] pl-9 pr-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="oc-btn-contrast min-h-11 cursor-pointer rounded-[4px] px-5 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? 'Memuat…' : 'Buka Portal'}
          </button>
        </form>

        {error && <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">{error}</p>}

        {orders !== null && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm tabular-nums text-[var(--v2-text-muted)]">
                Menampilkan {filtered.length} dari {orders.length} pesanan.
              </p>
              <Select
                aria-label="Filter status pesanan"
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-48"
              >
                <option value="all">Semua status</option>
                <option value="active">Sedang diproses</option>
                <option value="unpaid">Belum dibayar</option>
                <option value="done">Selesai</option>
              </Select>
            </div>

            {filtered.length === 0 ? (
              <p className="oc-card p-6 text-center text-sm text-[var(--v2-text-faint)]">
                Belum ada pesanan yang cocok.
              </p>
            ) : (
              <div className="grid gap-3">
                {filtered.map((o) => (
                  <article
                    key={o.code}
                    className="oc-card flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">
                        {o.code} · {tanggalJam(o.created_at)}
                      </p>
                      <p className="text-sm font-semibold text-[var(--v2-text-base)]">{o.service_label}</p>
                      <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
                        Status: <span className="font-medium capitalize text-[var(--v2-text-base)]">{o.status}</span> ·{' '}
                        {o.paid ? 'Lunas' : 'Belum lunas'} ·{' '}
                        {o.price != null ? rupiah(o.price) : 'Menunggu harga'}
                      </p>
                    </div>
                    <Link
                      href={`/lacak/${encodeURIComponent(o.code)}`}
                      className="oc-btn-neutral inline-flex min-h-11 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
                    >
                      Lacak
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </NextShell>
  );
}
