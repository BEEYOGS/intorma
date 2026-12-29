import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Receipt,
  Send,
  ShieldCheck,
  X,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { AppLink } from '../../lib/router';
import { rupiah, tanggalJam, waHref } from '../../lib/format';
import { parsePaymentProofNote } from '../../lib/payment';
import { STATUS_META } from '../../lib/status';
import {
  buildCsv,
  csvDateStamp,
  downloadCsv,
  filterByDateRange,
  type CsvColumn,
} from '../../lib/export-csv';
import { ReportExportBar } from '../../components/admin/ReportExportBar';
import { BankLogo } from '../../components/ui/BankLogo';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { isPaymentReminderEligible } from '../../lib/payment-reminder';
import type { Order } from '../../lib/types';

type PayTab = 'review' | 'unpaid' | 'paid';

export function AdminPaymentsPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<PayTab>('review');
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [reminderOrder, setReminderOrder] = useState<Order | null>(null);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');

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

  const exportOrders = useMemo(
    () => filterByDateRange(displayed, exportFrom, exportTo, (order) => order.created_at),
    [displayed, exportFrom, exportTo],
  );

  const handleExportPayments = () => {
    const columns: CsvColumn<Order>[] = [
      { header: 'Kode', value: (o) => o.code },
      { header: 'Tanggal Masuk', value: (o) => tanggalJam(o.created_at) },
      { header: 'Pemesan', value: (o) => o.name },
      { header: 'WhatsApp', value: (o) => o.wa },
      { header: 'Layanan', value: (o) => o.service_label },
      { header: 'Status Produksi', value: (o) => STATUS_META[o.status].label },
      { header: 'Status Pembayaran', value: (o) => (o.paid ? 'Lunas' : o.payment_status) },
      { header: 'Total (Rp)', value: (o) => o.price },
      { header: 'Promo', value: (o) => o.promo_code },
      { header: 'Diskon (Rp)', value: (o) => o.discount_amount },
      { header: 'Bukti Pembayaran', value: (o) => o.payment_proof_note },
      { header: 'Waktu Bukti', value: (o) => (o.payment_proof_at ? tanggalJam(o.payment_proof_at) : '') },
      { header: 'Tenggat', value: (o) => (o.deadline_at ? tanggalJam(o.deadline_at) : '') },
    ];
    const stamp =
      exportFrom || exportTo
        ? `${exportFrom || 'awal'}-sd-${exportTo || 'akhir'}`
        : csvDateStamp();
    downloadCsv(
      `intorma-pembayaran-${tab}-${stamp}.csv`,
      buildCsv(exportOrders, columns),
    );
    showToast(`Laporan ${exportOrders.length} pembayaran diunduh.`, 'success');
  };

  const totalUnpaidAmount = unpaidOrders.reduce((sum, o) => sum + (o.price ?? 0), 0);
  const totalPaidAmount = paidOrders.reduce((sum, o) => sum + (o.price ?? 0), 0);

  const handleSendPaymentReminder = async () => {
    if (!reminderOrder) return;
    const order = reminderOrder;
    setBusyCode(order.code);
    try {
      await api.adminSendPaymentReminder(order.code);
      showToast(`Pengingat pembayaran ${order.code} terkirim via WhatsApp.`, 'success');
      setReminderOrder(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim pengingat pembayaran.', 'error');
    } finally {
      setBusyCode(null);
    }
  };

  const handleCopyAccount = async () => {
    if (!settings?.bankAccount) return;
    const result = await copyText(settings.bankAccount);
    if (result.ok) {
      setCopiedAcc(true);
      showToast(`Rekening ${settings.bankAccount} disalin.`, 'success');
      setTimeout(() => setCopiedAcc(false), 1800);
    } else {
      showToast(copyFailureMessage('nomor rekening', result), 'error');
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
          <div className="rounded-lg border border-[#d4af37]/35 bg-[var(--bg-subtle)] text-[var(--text-primary)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="shrink-0 rounded-md bg-white px-2.5 py-1.5">
                <BankLogo bank={settings.bankName} className="h-4 w-auto" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#d4af37]">
                    Rekening Penerima Aktif
                  </p>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--success-fg)]">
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
                className="inline-flex items-center gap-1.5 rounded-md border border-[#d4af37]/45 bg-[#d4af37]/15 px-3 py-1.5 text-xs font-medium text-[#fce8a6] hover:bg-[#d4af37]/25 cursor-pointer transition-colors"
              >
                {copiedAcc ? (
                  <>
                    <Check className="size-3.5 text-[var(--success-fg)]" />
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
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] transition-colors"
              >
                Ubah
              </AppLink>
            </div>
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)]">
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Menunggu Verifikasi</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--warning-fg)]">
              {pendingReview.length}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Total Belum Lunas ({unpaidOrders.length})</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {rupiah(totalUnpaidAmount)}
            </p>
          </div>
          <div className="bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Total Terkonfirmasi Lunas ({paidOrders.length})</p>
            <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--success-fg)]">
              {rupiah(totalPaidAmount)}
            </p>
          </div>
        </section>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] p-1 w-full sm:w-fit overflow-x-auto">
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
              className={`whitespace-nowrap shrink-0 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                  : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <ReportExportBar
          from={exportFrom}
          to={exportTo}
          count={exportOrders.length}
          onFromChange={setExportFrom}
          onToChange={setExportTo}
          onExport={handleExportPayments}
          label="Ekspor pembayaran"
        />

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
          <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg)]">
            {displayed.map((order) => {
              const parsed = parsePaymentProofNote(order.payment_proof_note);
              return (
                <div
                  key={order.code}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <AppLink
                        href={`/nota/${order.code}`}
                        className="font-mono text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        {order.code}
                      </AppLink>
                      <StatusBadge status={order.status} compact />
                      {order.payment_status === 'pending_review' && (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--warning-fg)]">
                          <Clock className="size-3.5 shrink-0" />
                          <span>Menunggu Verifikasi</span>
                        </span>
                      )}
                      {order.payment_status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--danger-fg)]">
                          <AlertCircle className="size-3.5 shrink-0" />
                          <span>Ditolak</span>
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[var(--text-primary)]">
                      <strong className="font-medium">{order.name}</strong> ·{' '}
                      <span className="text-[var(--text-secondary)]">{order.service_label}</span>
                    </p>

                    {order.payment_proof_note && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[var(--text-secondary)]">
                        {parsed.isStructured ? (
                          <span>
                            {[
                              parsed.method,
                              parsed.sender ? `a.n. ${parsed.sender}` : null,
                              parsed.nominal,
                              parsed.ref ? `Ref: ${parsed.ref}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        ) : (
                          <span>
                            Bukti: <strong className="font-medium text-[var(--text-primary)]">{order.payment_proof_note}</strong>
                          </span>
                        )}
                        {order.payment_proof_at && (
                          <span className="text-[var(--text-muted)]">
                            {tanggalJam(order.payment_proof_at)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-left lg:text-right mr-2">
                      <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {rupiah(order.price)}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {order.paid ? 'Sudah lunas' : 'Menunggu pelunasan'}
                      </p>
                    </div>

                    {!order.paid && (
                      <Button
                        size="sm"
                        loading={busyCode === order.code}
                        onClick={() =>
                          handleAction(order, { payment_status: 'approved', paid: true })
                        }
                      >
                        <Check className="size-3.5" />
                        Setujui &amp; Lunas
                      </Button>
                    )}

                    {tab === 'unpaid' && isPaymentReminderEligible(order) && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setReminderOrder(order)}
                      >
                        <Send className="size-3.5" />
                        Kirim Pengingat
                      </Button>
                    )}

                    {order.payment_status === 'pending_review' && (
                      <Button
                        size="sm"
                        variant="secondary"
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
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <Receipt className="size-3" />
                      Nota
                    </AppLink>

                    <a
                      href={waHref(
                        order.wa,
                        `Halo Kak ${order.name}, terkait pembayaran pesanan ${order.code} (${rupiah(order.price)}).`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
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
      <ConfirmationDialog
        open={Boolean(reminderOrder)}
        title="Kirim pengingat pembayaran?"
        description={
          reminderOrder
            ? `Kirim pesan WhatsApp ke ${reminderOrder.name} (${reminderOrder.wa}) untuk pesanan ${reminderOrder.code} sebesar ${rupiah(reminderOrder.price)}?`
            : ''
        }
        confirmLabel="Kirim WhatsApp"
        loading={Boolean(reminderOrder && busyCode === reminderOrder.code)}
        onConfirm={handleSendPaymentReminder}
        onCancel={() => {
          if (!busyCode) setReminderOrder(null);
        }}
      />
    </AdminShell>
  );
}
