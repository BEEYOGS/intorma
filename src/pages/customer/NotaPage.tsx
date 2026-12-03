import React, { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { api } from '../../lib/api';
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
      .getOrder(code)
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
      <div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b] p-8">
        <div className="mx-auto max-w-3xl">
          <LoadingSkeleton rows={6} />
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b] p-8">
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
  const paidStampCls = order.paid
    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
    : order.payment_status === 'pending_review'
      ? 'border-amber-600 bg-amber-50 text-amber-700'
      : 'border-zinc-400 bg-zinc-100 text-zinc-700';

  return (
    <div className="min-h-dvh bg-[#f4f4f5] dark:bg-[#09090b] py-8">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 sm:px-0">
        <AppLink
          href={`/lacak/${order.code}`}
          className="intorma-pill inline-flex items-center gap-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="size-3.5" />
          <span>Kembali ke Lacak</span>
        </AppLink>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-zinc-500">Nota {order.code}</span>
          <Button size="sm" onClick={() => window.print()} className="intorma-pill">
            <Printer className="size-3.5" />
            <span>Cetak / Simpan PDF</span>
          </Button>
        </div>
      </div>

      {/* White A4 Paper Sheet */}
      <article className="nota-paper intorma-card mx-auto shadow-xl">
        {/* Custom Obsidian Studio Header Plaque */}
        <header className="intorma-frame bg-[#09090b] text-white p-6 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <BrandLogo variant="dark" className="h-6 w-auto" />
              <span className="intorma-pill border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] tracking-wider text-zinc-300">
                STUDIO NOTA RESMI
              </span>
            </div>
            <div className="space-y-0.5 text-xs text-zinc-400">
              <p>Studio Desain Visual &amp; Produksi Cetak Presisi</p>
              <p className="font-mono text-[11px] text-zinc-300">WhatsApp · {settings.waDisplay}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Nomor Referensi
              </p>
              <p className="font-mono text-lg sm:text-xl font-bold tracking-tight text-white">
                {order.code}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                Terbit {tanggal(order.created_at)}
              </p>
            </div>
            <div className="intorma-frame bg-white p-1.5 shrink-0">
              <DeterministicQrSvg value={order.code} />
            </div>
          </div>
        </header>

        {/* Customer, Deadline & Studio Stamp Seal */}
        <section className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-3 text-sm">
          <div className="intorma-frame border border-zinc-200 bg-zinc-50/70 p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Pemesan</p>
            <p className="mt-1 font-display font-semibold text-zinc-950">{order.name}</p>
            <p className="font-mono text-xs text-zinc-600 mt-0.5">+{order.wa}</p>
          </div>

          <div className="intorma-frame border border-zinc-200 bg-zinc-50/70 p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Layanan &amp; Target
            </p>
            <p className="mt-1 font-display font-semibold text-zinc-950">{order.service_label}</p>
            <p className="font-mono text-xs text-zinc-600 mt-0.5">
              {order.deadline_at ? tanggalJam(order.deadline_at) : 'Jadwal Fleksibel'}
            </p>
          </div>

          <div className="intorma-frame border border-zinc-200 bg-zinc-50/70 p-4 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Status Produksi &amp; Bayar
              </p>
              <p className="mt-1 font-semibold" style={{ color: meta.printColor }}>
                {meta.label}
              </p>
            </div>
            <div className="mt-2">
              <span
                className={`intorma-pill inline-flex items-center border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider ${paidStampCls}`}
              >
                {order.paid
                  ? 'LUNAS TERVERIFIKASI'
                  : order.payment_status === 'pending_review'
                    ? 'CEK BUKTI TRANSFER'
                    : 'BELUM LUNAS'}
              </span>
            </div>
          </div>
        </section>

        {/* Itemized Table */}
        <section className="py-2">
          <div className="intorma-frame overflow-hidden border border-zinc-200">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-100/80 text-[11px] font-mono uppercase text-zinc-600">
                  <th className="py-2.5 px-4">Item / Spesifikasi</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                  <th className="py-2.5 px-4 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 bg-white">
                {order.snapshot?.lines?.length ? (
                  order.snapshot.lines.map((line, i) => (
                    <tr key={i}>
                      <td className="py-3 px-4 font-medium text-zinc-950">{line.label}</td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-600">
                        {line.detail || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-950">
                        {rupiah(line.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-3 px-4 font-medium text-zinc-950">{order.service_label}</td>
                    <td className="py-3 px-4 text-xs text-zinc-600">
                      {order.brief || 'Sesuai kesepakatan'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-950">
                      {order.price != null ? rupiah(order.price) : 'Menunggu harga'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {order.brief && order.snapshot?.lines?.length ? (
            <div className="intorma-frame mt-4 border border-zinc-200 bg-zinc-50/60 px-4 py-3 text-xs text-zinc-700">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 block mb-1">
                Catatan Brief
              </span>
              {order.brief}
            </div>
          ) : null}

          <div className="mt-6 flex flex-col items-end">
            <div className="intorma-frame w-full sm:w-72 border border-zinc-200 bg-zinc-50/70 p-4 space-y-2 text-sm">
              {order.subtotal != null && order.discount_amount > 0 && (
                <div className="flex justify-between text-zinc-600">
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
              <div className="flex justify-between border-t border-zinc-300 pt-2 text-base font-bold text-zinc-950">
                <span>Total Tagihan</span>
                <span className="font-mono tabular-nums">
                  {order.price != null ? rupiah(order.price) : '-'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Payment Footer */}
        <footer className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-zinc-200 pt-6 text-xs text-zinc-600">
          <div className="intorma-frame border border-zinc-200 bg-zinc-950 text-white p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#f3d16c]">
              Rekening Resmi Pembayaran
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-white">
              {settings.bankName} · {settings.bankAccount}
            </p>
            <p className="mt-0.5 text-zinc-300">a.n. {settings.bankHolder}</p>
          </div>

          <div className="flex flex-col justify-between sm:text-right py-1">
            <div>
              <p className="font-medium text-zinc-900">
                Terima kasih telah mempercayakan produksi kepada in.torma.
              </p>
              <p className="mt-1 text-zinc-500">
                Simpan nota ini sebagai bukti sah transaksi &amp; pengambilan pesanan.
              </p>
            </div>
            <p className="font-mono text-[11px] text-zinc-500 mt-3">
              Pelacakan daring: /lacak/{order.code}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
