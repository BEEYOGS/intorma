import React, { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { api, getSavedCustomer } from '../../lib/api';
import { rupiah, tanggal, tanggalJam } from '../../lib/format';
import { STATUS_META, asStatus } from '../../lib/status';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { BrandLogo } from '../../components/ui/BrandLogo';
import type { Order, PaymentSettings } from '../../lib/types';

function DeterministicQrSvg({ value }: { value: string }) {
  const cells = 9;
  const bits: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const corner =
        (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      if (corner) {
        const isEdge = r === 0 || r === 2 || c === 0 || c === 2 || r === cells - 1 || c === cells - 1 || r === cells - 3 || c === cells - 3;
        bits.push(isEdge || (r === 1 && c === 1) || (r === 1 && c === cells - 2) || (r === cells - 2 && c === 1));
      } else {
        const bit = ((hash >> ((r * cells + c) % 24)) & 1) === 1 || (r + c + value.length) % 3 === 0;
        bits.push(bit);
      }
    }
  }
  return (
    <svg viewBox="0 0 90 90" className="size-20 shrink-0" aria-label={`Kode verifikasi ${value}`}>
      <rect width="90" height="90" fill="#ffffff" />
      {bits.map((on, idx) => {
        if (!on) return null;
        const r = Math.floor(idx / cells);
        const c = idx % cells;
        return <rect key={idx} x={c * 10 + 1} y={r * 10 + 1} width="8" height="8" fill="#09090b" />;
      })}
    </svg>
  );
}

export function NotaPage({ code }: { code: string }) {
  const { bootstrap } = useApp();
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>(bootstrap.settings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getOrder(code, getSavedCustomer()?.wa)
      .then((res) => {
        setOrder(res.order);
        setSettings(res.settings);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Nota tidak ditemukan.');
      })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[var(--bg-subtle)] p-8">
        <div className="mx-auto max-w-3xl">
          <LoadingSkeleton rows={6} />
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-dvh bg-[var(--bg-subtle)] p-8">
        <div className="mx-auto max-w-xl space-y-4">
          <ErrorState description={error || 'Pesanan tidak ditemukan.'} />
          <AppLink href="/lacak" className="text-sm text-[#0070f3] hover:underline">
            Kembali ke halaman lacak
          </AppLink>
        </div>
      </div>
    );
  }

  const meta = STATUS_META[asStatus(order.status)];
  const paidTextCls = order.paid
    ? 'text-emerald-700'
    : order.payment_status === 'pending_review'
      ? 'text-amber-700'
      : 'text-neutral-600';

  return (
    <div className="min-h-dvh bg-[var(--bg-subtle)] py-8">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 sm:px-0">
        <AppLink
          href={`/lacak/${order.code}`}
          className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          <span>Kembali ke Lacak</span>
        </AppLink>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[var(--text-muted)]">Nota {order.code}</span>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-3.5" />
            <span>Cetak / Simpan PDF</span>
          </Button>
        </div>
      </div>

      {/* White A4 Paper Sheet */}
      <article className="nota-paper mx-auto rounded-lg shadow-xl">
        {/* Obsidian Studio Header Plaque */}
        <header className="rounded-md bg-[#0a0a0a] text-white p-6 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <BrandLogo variant="dark" className="h-6 w-auto" />
              <span className="font-mono text-[10px] tracking-wider uppercase text-neutral-400">
                · Nota Resmi Studio
              </span>
            </div>
            <div className="space-y-0.5 text-xs text-neutral-400">
              <p>Studio Desain Visual &amp; Produksi Cetak Presisi</p>
              <p className="font-mono text-[11px] text-neutral-300">WhatsApp · {settings.waDisplay}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                Nomor Referensi
              </p>
              <p className="font-mono text-lg sm:text-xl font-bold tracking-tight tabular-nums text-white">
                {order.code}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-neutral-400">
                Terbit {tanggal(order.created_at)}
              </p>
            </div>
            <div className="rounded-md bg-white p-1.5 shrink-0">
              <DeterministicQrSvg value={order.code} />
            </div>
          </div>
        </header>

        {/* Customer, Deadline & Studio Stamp */}
        <section className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-neutral-200 bg-neutral-200 my-6 sm:grid-cols-3 text-sm">
          <div className="bg-neutral-50/90 p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Pemesan</p>
            <p className="mt-1 font-display font-semibold text-neutral-950">{order.name}</p>
            <p className="font-mono text-xs text-neutral-600 mt-0.5">+{order.wa}</p>
          </div>

          <div className="bg-neutral-50/90 p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
              Layanan &amp; Target
            </p>
            <p className="mt-1 font-display font-semibold text-neutral-950">{order.service_label}</p>
            <p className="font-mono text-xs text-neutral-600 mt-0.5">
              {order.deadline_at ? tanggalJam(order.deadline_at) : 'Jadwal Fleksibel'}
            </p>
          </div>

          <div className="bg-neutral-50/90 p-4 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                Status Produksi &amp; Bayar
              </p>
              <p className="mt-1 font-semibold" style={{ color: meta.printColor }}>
                {meta.label}
              </p>
            </div>
            <p className={`mt-2 font-mono text-[11px] font-bold tracking-wider ${paidTextCls}`}>
              {order.paid
                ? 'LUNAS TERVERIFIKASI'
                : order.payment_status === 'pending_review'
                  ? 'CEK BUKTI TRANSFER'
                  : 'BELUM LUNAS'}
            </p>
          </div>
        </section>

        {/* Itemized Table */}
        <section className="py-2">
          <div className="overflow-hidden rounded-md border border-neutral-200">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-100 text-[11px] font-mono uppercase text-neutral-600">
                  <th className="py-2.5 px-4">Item / Spesifikasi</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                  <th className="py-2.5 px-4 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {order.snapshot?.lines?.length ? (
                  order.snapshot.lines.map((line, i) => (
                    <tr key={i}>
                      <td className="py-3 px-4 font-medium text-neutral-950">{line.label}</td>
                      <td className="py-3 px-4 font-mono text-xs text-neutral-600">
                        {line.detail || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-950">
                        {rupiah(line.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-3 px-4 font-medium text-neutral-950">{order.service_label}</td>
                    <td className="py-3 px-4 text-xs text-neutral-600">
                      {order.brief || 'Sesuai kesepakatan'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-950">
                      {order.price != null ? rupiah(order.price) : 'Menunggu harga'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {order.brief && order.snapshot?.lines?.length ? (
            <div className="mt-4 rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-700">
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 block mb-1">
                Catatan Brief
              </span>
              {order.brief}
            </div>
          ) : null}

          <div className="mt-6 flex flex-col items-end">
            <div className="w-full sm:w-72 rounded-md border border-neutral-200 bg-neutral-50 p-4 space-y-2 text-sm">
              {order.subtotal != null && order.discount_amount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{rupiah(order.subtotal)}</span>
                </div>
              )}
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({order.promo_code})</span>
                  <span className="font-mono tabular-nums">−{rupiah(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-300 pt-2 text-base font-bold text-neutral-950">
                <span>Total Tagihan</span>
                <span className="font-mono tabular-nums">
                  {order.price != null ? rupiah(order.price) : '-'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Payment Footer */}
        <footer className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-neutral-200 pt-6 text-xs text-neutral-600">
          <div className="rounded-md bg-[#0a0a0a] text-white p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#f3d16c]">
              Rekening Resmi Pembayaran
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-white">
              {settings.bankName} · {settings.bankAccount}
            </p>
            <p className="mt-0.5 text-neutral-300">a.n. {settings.bankHolder}</p>
          </div>

          <div className="flex flex-col justify-between sm:text-right py-1">
            <div>
              <p className="font-medium text-neutral-900">
                Terima kasih telah mempercayakan produksi kepada in.torma.
              </p>
              <p className="mt-1 text-neutral-500">
                Simpan nota ini sebagai bukti sah transaksi &amp; pengambilan pesanan.
              </p>
            </div>
            <p className="font-mono text-[11px] text-neutral-500 mt-3">
              Pelacakan daring: /lacak/{order.code}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
