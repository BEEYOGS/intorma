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
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Portal pelanggan
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Riwayat pesanan Anda</h1>
          </div>
          <Link
            href="/pesan"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Chat Studio
          </Link>
        </div>

        <form onSubmit={handleLoad} className="card flex flex-wrap gap-2 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              required
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="Nomor WhatsApp pemesan (mis. 0812...)"
              className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            {loading ? 'Memuat…' : 'Buka Portal'}
          </button>
        </form>

        {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

        {orders !== null && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[var(--text-secondary)]">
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
              <p className="card p-6 text-center text-sm text-[var(--text-muted)]">
                Belum ada pesanan yang cocok.
              </p>
            ) : (
              <div className="grid gap-3">
                {filtered.map((o) => (
                  <article
                    key={o.code}
                    className="card flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs text-[var(--text-muted)]">
                        {o.code} · {tanggalJam(o.created_at)}
                      </p>
                      <p className="text-sm font-semibold">{o.service_label}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Status: <span className="font-medium capitalize">{o.status}</span> ·{' '}
                        {o.paid ? 'Lunas' : 'Belum lunas'} ·{' '}
                        {o.price != null ? rupiah(o.price) : 'Menunggu harga'}
                      </p>
                    </div>
                    <Link
                      href={`/lacak/${o.code}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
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
