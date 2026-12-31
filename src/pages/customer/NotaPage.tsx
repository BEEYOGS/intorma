import React, { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from '../../components/ui/d2-icons';
import { QRCodeSVG } from 'qrcode.react';
import { AppLink, useApp } from '../../lib/router';
import { api, getSavedCustomer } from '../../lib/api';
import { rupiah, tanggal, tanggalJam } from '../../lib/format';
import { STATUS_META, asStatus } from '../../lib/status';
import { Button } from '../../components/ui/Button';
import { ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { ReviewForm } from '../../components/ui/ReviewForm';
import { OrderShareButton } from '../../components/ui/OrderShareButton';
import type { Order, PaymentSettings } from '../../lib/types';

function NotaQr({ code }: { code: string }) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://in-torma.vercel.app';
  return (
    <QRCodeSVG
      value={`${origin}/lacak/${encodeURIComponent(code)}`}
      size={112}
      level="M"
      marginSize={4}
      fgColor="#09090b"
      bgColor="#ffffff"
      title={`QR lacak pesanan ${code}`}
      className="shrink-0"
    />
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
          <AppLink href="/lacak" className="text-sm text-[var(--accent)] hover:underline">
            Kembali ke halaman lacak
          </AppLink>
        </div>
      </div>
    );
  }

  const meta = STATUS_META[asStatus(order.status)];
  const paidTextCls = order.paid
    ? 'text-[var(--success-fg)]'
    : order.payment_status === 'pending_review'
      ? 'text-[var(--warning-fg)]'
      : 'text-[var(--text-secondary)]';

  return (
    <div className="min-h-dvh bg-[var(--bg-subtle)] py-8">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 min-[826px]:px-0">
        <AppLink
          href={`/lacak/${order.code}`}
          className="comfort-target inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          <span>Kembali ke Lacak</span>
        </AppLink>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <span className="font-mono text-xs text-[var(--text-muted)]">Nota {order.code}</span>
          <OrderShareButton
            code={order.code}
            serviceLabel={order.service_label}
            statusLabel={meta.label}
            price={order.price}
            paid={order.paid}
          />
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-3.5" />
            <span>Cetak / Simpan PDF</span>
          </Button>
        </div>
      </div>

      {/* White A4 Paper Sheet */}
      <article className="nota-paper mx-auto rounded-lg shadow-xl">
        {/* Obsidian Studio Header Plaque */}
        <header className="relative overflow-hidden rounded-md bg-[#09090b] text-white p-6 pt-7 flex flex-wrap items-center justify-between gap-6">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1"
            style={{ backgroundImage: 'var(--gradient-brand)' }}
          />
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

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-left sm:text-right">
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
              <NotaQr code={order.code} />
            </div>
          </div>
        </header>

        {/* Customer, Deadline & Studio Stamp */}
        <section className="my-6 grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[#e4e4e7] bg-[#e4e4e7] text-sm sm:grid-cols-3">
          <div className="bg-[#fafafa] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">Pemesan</p>
            <p className="mt-1 font-display font-semibold text-[#09090b]">{order.name}</p>
            <p className="font-mono text-xs text-[#3f3f46] mt-0.5 tabular-nums">+{String(order.wa).replace(/^\+/, '')}</p>
          </div>

          <div className="bg-[#fafafa] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
              Layanan &amp; Target
            </p>
            <p className="mt-1 font-display font-semibold text-[#09090b]">{order.service_label}</p>
            <p className="font-mono text-xs text-[#3f3f46] mt-0.5">
              {order.deadline_at ? tanggalJam(order.deadline_at) : 'Jadwal Fleksibel'}
            </p>
          </div>

          <div className="bg-[#fafafa] p-4 flex flex-col justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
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
          <div className="overflow-hidden rounded-md border border-[#e4e4e7]">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#e4e4e7] bg-[#f4f4f5] text-[11px] font-mono uppercase text-[#3f3f46]">
                  <th className="py-2.5 px-4">Item / Spesifikasi</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                  <th className="py-2.5 px-4 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e4e7] bg-white">
                {order.snapshot?.lines?.length ? (
                  order.snapshot.lines.map((line, i) => (
                    <tr key={i}>
                      <td className="py-3 px-4 font-medium text-[#09090b]">{line.label}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#3f3f46]">
                        {line.detail || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#09090b]">
                        {rupiah(line.amount)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="py-3 px-4 font-medium text-[#09090b]">{order.service_label}</td>
                    <td className="py-3 px-4 text-xs text-[#3f3f46]">
                      {order.brief || 'Sesuai kesepakatan'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#09090b]">
                      {order.price != null ? rupiah(order.price) : 'Menunggu harga'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {order.brief && order.snapshot?.lines?.length ? (
            <div className="mt-4 rounded-md border border-[#e4e4e7] bg-[#fafafa] px-4 py-3 text-xs text-neutral-700">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717a] block mb-1">
                Catatan Brief
              </span>
              {order.brief}
            </div>
          ) : null}

          <div className="mt-6 flex flex-col items-end">
            <div className="w-full sm:w-72 rounded-md border border-[#e4e4e7] bg-[#fafafa] p-4 space-y-2 text-sm shadow-[0_1px_0_#fff_inset]">
              {order.subtotal != null && order.discount_amount > 0 && (
                <div className="flex justify-between text-[#3f3f46]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{rupiah(order.subtotal)}</span>
                </div>
              )}
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-[var(--success-fg)]">
                  <span>Promo ({order.promo_code})</span>
                  <span className="font-mono tabular-nums">−{rupiah(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#a1a1aa] pt-2 text-base font-bold text-[#09090b]">
                <span>Total Tagihan</span>
                <span className="font-mono tabular-nums">
                  {order.price != null ? rupiah(order.price) : '-'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Payment Footer */}
        <footer className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#e4e4e7] pt-6 text-xs text-[#3f3f46]">
          <div className="rounded-md bg-[#09090b] text-white p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-white/70">
              Rekening Resmi Pembayaran
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-white">
              {settings.bankName} · {settings.bankAccount}
            </p>
            <p className="mt-0.5 text-neutral-300">a.n. {settings.bankHolder}</p>
          </div>

          <div className="flex flex-col justify-between sm:text-right py-1">
            <div>
              <p className="font-medium text-[#09090b]">
                Terima kasih telah mempercayakan produksi kepada in.torma.
              </p>
              <p className="mt-1 text-[#71717a]">
                Simpan nota ini sebagai bukti sah transaksi &amp; pengambilan pesanan.
              </p>
            </div>
            <p className="font-mono text-[11px] text-[#71717a] mt-3">
              Pelacakan daring: /lacak/{order.code}
            </p>
          </div>
        </footer>
      </article>

      {order.status === 'selesai' && (
        <div className="no-print mx-auto mt-6 max-w-[210mm] px-4 min-[826px]:px-0">
          <ReviewForm
            orderCode={order.code}
            customerWa={order.wa}
            defaultName={order.name}
            title="Beri Ulasan untuk Pesanan Ini"
          />
        </div>
      )}
    </div>
  );
}
