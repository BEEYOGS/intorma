import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Printer, ShieldCheck, X } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { AppLink } from '../../lib/router';
import { rupiah, tanggalJam, waHref } from '../../lib/format';
import { parsePaymentProofNote } from '../../lib/payment';
import { BankLogo } from '../../components/ui/BankLogo';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import type { Order } from '../../lib/types';

type PayTab = 'review' | 'unpaid' | 'paid';

export function AdminPaymentsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<PayTab>('review');
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [copiedAcc, setCopiedAcc] = useState(false);

  const orders = data?.orders ?? [];
  const settings = data?.settings;

  const pendingReview = useMemo(
    () => orders.filter((o) => o.payment_status === 'pending_review' && o.status !== 'batal'),
    [orders],
  );

  const unpaidOrders = useMemo(
    () => orders.filter((o) => !o.paid && o.status !== 'batal'),
    [orders],
  );

  const paidOrders = useMemo(
    () => orders.filter((o) => o.paid && o.status !== 'batal'),
    [orders],
  );

  const displayed = tab === 'review' ? pendingReview : tab === 'unpaid' ? unpaidOrders : paidOrders;

  const totalUnpaidAmount = unpaidOrders.reduce((sum, o) => sum + (o.price ?? 0), 0);
  const totalPaidAmount = paidOrders.reduce((sum, o) => sum + (o.price ?? 0), 0);

  const handleCopyAccount = async () => {
    if (!settings?.bankAccount) return;
    try {
      await navigator.clipboard.writeText(settings.bankAccount);
      setCopiedAcc(true);
      showToast(`Rekening ${settings.bankAccount} disalin.`, 'success');
      setTimeout(() => setCopiedAcc(false), 1800);
    } catch {
      showToast('Gagal menyalin nomor rekening.', 'error');
    }
  };

  const handleAction = async (
    order: Order,
    payload: { payment_status: 'approved' | 'rejected'; paid: boolean },
  ) => {
    setBusyCode(order.code);
    try {
      await api.adminUpdateOrder(order.code, payload);
      showToast(
        payload.paid
          ? `Pembayaran ${order.code} disetujui & ditandai lunas.`
          : `Bukti pembayaran ${order.code} ditolak.`,
        payload.paid ? 'success' : 'info',
      );
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui pembayaran.', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <AdminShell active="payments" title="Pembayaran">
      <div className="space-y-6">
        {/* Studio Receiving Account Plaque */}
        {settings && (
          <div className="intorma-card border border-[#d4af37]/35 bg-[#0a0907] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="intorma-pill shrink-0 bg-white px-2.5 py-1.5">
                <BankLogo bank={settings.bankName} className="h-4 w-auto" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#d4af37]">
                    Rekening Penerima Aktif
                  </p>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                    <ShieldCheck aria-hidden="true" className="size-3" />
                    Aktif
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-sm sm:text-base font-semibold tracking-wider text-[#faf6e8] truncate">
                  {settings.bankAccount} · a.n. {settings.bankHolder}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyAccount}
                className="intorma-pill inline-flex items-center gap-1.5 border border-[#d4af37]/45 bg-[#d4af37]/15 px-3 py-1.5 text-xs font-medium text-[#fce8a6] hover:bg-[#d4af37]/25 cursor-pointer"
              >
                {copiedAcc ? (
                  <>
                    <Check className="size-3.5 text-emerald-300" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 text-[#f3d16c]" />
                    <span>Salin Rekening</span>
                  </>
                )}
              </button>
              <AppLink
                href="/admin/pengaturan"
                className="intorma-pill border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                Ubah
              </AppLink>
            </div>
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Menunggu Verifikasi</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {pendingReview.length}
            </p>
          </div>
          <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Total Belum Lunas ({unpaidOrders.length})</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
              {rupiah(totalUnpaidAmount)}
            </p>
          </div>
          <div className="intorma-card border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4">
            <p className="text-xs text-zinc-500">Total Terkonfirmasi Lunas ({paidOrders.length})</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {rupiah(totalPaidAmount)}
            </p>
          </div>
        </section>

        {/* Tab Bar */}
        <div className="intorma-pill flex items-center gap-1 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1 w-full sm:w-fit overflow-x-auto">
          {(
            [
              { id: 'review', label: `Verifikasi (${pendingReview.length})` },
              { id: 'unpaid', label: `Belum Lunas (${unpaidOrders.length})` },
              { id: 'paid', label: `Lunas (${paidOrders.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`intorma-pill whitespace-nowrap shrink-0 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <ErrorState description={error} onRetry={reload} />
        ) : displayed.length === 0 ? (
          <EmptyState
            title={
              tab === 'review'
                ? 'Tidak ada bukti transfer tertunda'
                : tab === 'unpaid'
                  ? 'Semua pesanan aktif sudah lunas'
                  : 'Belum ada pembayaran lunas'
            }
            description="Konfirmasi transfer yang dikirim pelanggan dari halaman Lacak Pesanan akan muncul di sini."
          />
        ) : (
          <div className="space-y-3">
            {displayed.map((order) => {
              const parsed = parsePaymentProofNote(order.payment_proof_note);
              return (
                <div
                  key={order.code}
                  className="intorma-frame border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <AppLink
                        href={`/nota/${order.code}`}
                        className="font-mono text-sm font-semibold text-zinc-950 dark:text-zinc-50 hover:text-[#0070f3]"
                      >
                        {order.code}
                      </AppLink>
                      <StatusBadge status={order.status} />
                      {order.payment_status === 'pending_review' && (
                        <span className="intorma-pill border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          Menunggu Verifikasi
                        </span>
                      )}
                      {order.payment_status === 'rejected' && (
                        <span className="intorma-pill border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-red-600 dark:text-red-400">
                          Ditolak
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-zinc-800 dark:text-zinc-200">
                      <strong className="font-medium">{order.name}</strong> ·{' '}
                      <span className="text-zinc-500">{order.service_label}</span>
                    </p>

                    {order.payment_proof_note && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {parsed.isStructured ? (
                          <>
                            {parsed.method && (
                              <span className="intorma-pill border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                                {parsed.method}
                              </span>
                            )}
                            {parsed.sender && (
                              <span className="intorma-pill border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
                                a.n. {parsed.sender}
                              </span>
                            )}
                            {parsed.nominal && (
                              <span className="intorma-pill border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {parsed.nominal}
                              </span>
                            )}
                            {parsed.ref && (
                              <span className="intorma-pill border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-500">
                                Ref: {parsed.ref}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-zinc-600 dark:text-zinc-400">
                            Bukti: <span className="font-medium">{order.payment_proof_note}</span>
                          </span>
                        )}
                        {order.payment_proof_at && (
                          <span className="font-mono text-[11px] text-zinc-500">
                            · {tanggalJam(order.payment_proof_at)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="text-left lg:text-right mr-2">
                      <p className="font-mono text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                        {rupiah(order.price)}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {order.paid ? 'Sudah lunas' : 'Menunggu pelunasan'}
                      </p>
                    </div>

                    {!order.paid && (
                      <Button
                        size="sm"
                        className="intorma-pill"
                        loading={busyCode === order.code}
                        onClick={() =>
                          handleAction(order, { payment_status: 'approved', paid: true })
                        }
                      >
                        <Check className="size-3.5" />
                        Setujui &amp; Lunas
                      </Button>
                    )}

                    {order.payment_status === 'pending_review' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="intorma-pill"
                        loading={busyCode === order.code}
                        onClick={() =>
                          handleAction(order, { payment_status: 'rejected', paid: false })
                        }
                      >
                        <X className="size-3.5" />
                        Tolak
                      </Button>
                    )}

                    <AppLink
                      href={`/nota/${order.code}`}
                      className="intorma-pill inline-flex h-8 items-center gap-1 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                      <Printer className="size-3" />
                      Nota
                    </AppLink>

                    <a
                      href={waHref(
                        order.wa,
                        `Halo Kak ${order.name}, terkait pembayaran pesanan ${order.code} (${rupiah(order.price)}).`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="intorma-pill inline-flex h-8 items-center gap-1 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                      WA
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
