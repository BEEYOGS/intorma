import Link from 'next/link';
import { notFound } from 'next/navigation';
import { storeRepo } from '../../../server/store';
import { computePaymentBalance } from '../../../src/lib/dp-payment';
import { normalizeCode, rupiah, tanggalJam } from '../../../src/lib/format';
import { PrintNotaButton } from '../../_components/PrintNotaButton';

export const dynamic = 'force-dynamic';

export default async function NotaPage(props: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = await props.params;
  const code = normalizeCode(kode);
  const [order, settings] = await Promise.all([
    storeRepo.getOrderByCode(code),
    storeRepo.getSettings(),
  ]);
  if (!order) notFound();

  const balance = computePaymentBalance({ total: order.price, paid: order.paid });

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-8 text-[var(--text-primary)] print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            href={`/lacak/${order.code}`}
            className="text-sm text-[var(--text-secondary)] underline underline-offset-4"
          >
            &larr; Kembali ke Lacak Pesanan
          </Link>
          <PrintNotaButton />
        </div>

        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 print:rounded-none print:border-0 print:bg-white print:p-4">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5 print:border-zinc-300">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--text-muted)] print:text-zinc-500">
                Nota Pesanan
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">in.torma</h1>
              <p className="text-xs text-[var(--text-secondary)] print:text-zinc-600">
                Studio Desain &amp; Cetak · Singkawang
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="font-semibold text-sm">{order.code}</p>
              <p className="mt-1 text-[var(--text-muted)] print:text-zinc-500">
                {tanggalJam(order.created_at)}
              </p>
              <span className="mt-2 inline-block rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-[10px] font-semibold uppercase print:border-zinc-400">
                {balance.state}
              </span>
            </div>
          </header>

          <section className="grid gap-4 border-b border-[var(--border)] py-5 text-sm sm:grid-cols-2 print:border-zinc-300">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)] print:text-zinc-500">
                Kepada
              </p>
              <p className="mt-1 font-semibold">{order.name}</p>
            </div>
            <div className="sm:text-right">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)] print:text-zinc-500">
                Status Produksi
              </p>
              <p className="mt-1 font-semibold capitalize">{order.status}</p>
            </div>
          </section>

          <section className="py-5">
            <table className="w-full text-sm">
              <thead className="border-b border-[var(--border)] text-left font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)] print:border-zinc-300 print:text-zinc-500">
                <tr>
                  <th className="py-2">Layanan</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] print:divide-zinc-200">
                <tr>
                  <td className="py-3">
                    <p className="font-medium">{order.service_label}</p>
                    {order.brief && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)] print:text-zinc-600">
                        {order.brief}
                      </p>
                    )}
                  </td>
                  <td className="py-3 text-right tabular-nums">{order.qty ?? 1}</td>
                  <td className="py-3 text-right font-mono tabular-nums">
                    {order.price != null ? rupiah(order.price) : 'Menunggu konfirmasi'}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="space-y-1.5 border-t border-[var(--border)] pt-4 text-sm print:border-zinc-300">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)] print:text-zinc-600">Total Tagihan</span>
              <span className="font-mono font-semibold tabular-nums">
                {order.price != null ? rupiah(order.price) : '—'}
              </span>
            </div>
            {balance.dpAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)] print:text-zinc-600">DP Dibayar</span>
                <span className="font-mono tabular-nums">{rupiah(balance.dpAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-semibold print:border-zinc-300">
              <span>Sisa Pembayaran</span>
              <span className="font-mono tabular-nums">
                {balance.state === 'PAID' ? 'LUNAS' : rupiah(balance.remainingAmount)}
              </span>
            </div>
          </section>

          <footer className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs print:border-zinc-300 print:bg-zinc-50">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)] print:text-zinc-500">
              Transfer Resmi
            </p>
            <p className="mt-1 font-semibold">
              {settings.bankName} · <span className="font-mono">{settings.bankAccount}</span> · a.n.{' '}
              {settings.bankHolder}
            </p>
            {settings.note && (
              <p className="mt-1 text-[var(--text-secondary)] print:text-zinc-600">{settings.note}</p>
            )}
          </footer>
        </article>
      </div>
    </div>
  );
}
