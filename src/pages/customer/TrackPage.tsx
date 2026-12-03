import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Star,
  Store,
  Zap,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { BcaBankCard } from '../../components/ui/BcaBankCard';
import { ContextCard } from '../../components/ui/ContextCard';
import { OrderStatusTree } from '../../components/ui/OrderStatusTree';
import { AppLink, useApp } from '../../lib/router';
import { api } from '../../lib/api';
import {
  deadlineBadgeInfo,
  jam,
  normalizeCode,
  rupiah,
  tanggalJam,
  waHref,
} from '../../lib/format';
import {
  GATEWAY_PAYMENT_METHODS,
  type GatewayPaymentMethod,
} from '../../lib/gateway-config';
import {
  formatPaymentProofNote,
  parsePaymentProofNote,
  type PaymentMethod,
} from '../../lib/payment';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Textarea } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { GeistSection } from '../../components/ui/GeistGrid';
import { useToast } from '../../components/ui/Toast';
import type { MidtransChargeResult, Order, PaymentSettings } from '../../lib/types';

function StudioQrisCard({
  code,
  amount,
  holder,
}: {
  code: string;
  amount: number | null;
  holder: string;
}) {
  const cells = 11;
  const seed = `${code}-QRIS-INTORMA`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bits: boolean[] = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isCorner =
        (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      if (isCorner) {
        const edge =
          r === 0 ||
          r === 2 ||
          c === 0 ||
          c === 2 ||
          r === cells - 1 ||
          c === cells - 1 ||
          r === cells - 3 ||
          c === cells - 3;
        bits.push(
          edge ||
            (r === 1 && c === 1) ||
            (r === 1 && c === cells - 2) ||
            (r === cells - 2 && c === 1),
        );
      } else {
        bits.push((((hash >> ((r * cells + c) % 24)) & 1) === 1) || (r * 3 + c) % 4 === 0);
      }
    }
  }

  return (
    <div className="rounded-lg border border-neutral-800 bg-[#0a0a0a] text-white p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
            QRIS Dinamis · Studio
          </p>
          <p className="mt-0.5 font-display text-sm font-semibold">{holder} · in.torma</p>
        </div>
        <div className="shrink-0 rounded-md bg-white px-2.5 py-1">
          <img
            src="/logos/qris.svg"
            alt="Logo QRIS"
            className="h-4 w-auto object-contain"
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4 border-t border-neutral-800 pt-4">
        <div className="shrink-0 rounded-md bg-white p-2.5">
          <svg viewBox="0 0 110 110" className="size-24" aria-label={`QRIS untuk ${code}`}>
            <rect width="110" height="110" fill="#ffffff" />
            {bits.map((on, i) => {
              if (!on) return null;
              const r = Math.floor(i / cells);
              const c = i % cells;
              return <rect key={i} x={c * 10 + 1} y={r * 10 + 1} width="8" height="8" fill="#09090b" />;
            })}
          </svg>
        </div>
        <div className="space-y-1.5 text-center sm:text-left min-w-0">
          <p className="font-mono text-xs text-neutral-400">Nominal Pembayaran</p>
          <p className="font-mono text-lg font-semibold tabular-nums text-white">
            {amount != null ? rupiah(amount) : 'Sesuai nota'}
          </p>
          <p className="text-[11px] leading-relaxed text-neutral-400">
            Scan via BCA Mobile, GoPay, OVO, Dana, atau ShopeePay, lalu kirim nama pengirim di bawah.
          </p>
        </div>
      </div>
    </div>
  );
}

export function TrackPage({ codeParam }: { codeParam?: string }) {
  const { navigate, bootstrap } = useApp();
  const { showToast } = useToast();

  const [lookupInput, setLookupInput] = useState(codeParam || '');
  const [recentCodes, setRecentCodes] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('intorma-recent-orders') || '[]') as string[];
      return saved.length ? saved : ['INT-011226001', 'INT-011226002'];
    } catch {
      return ['INT-011226001', 'INT-011226002'];
    }
  });

  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>(bootstrap.settings);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [payMethod, setPayMethod] = useState<PaymentMethod>('bca');
  const [senderName, setSenderName] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [proofExtraNote, setProofExtraNote] = useState('');
  const [proofLoading, setProofLoading] = useState(false);

  const [reviewComment, setReviewComment] = useState('');
  const [reviewRole, setReviewRole] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [midtransEnabled, setMidtransEnabled] = useState(Boolean(bootstrap.gateways?.midtransEnabled));
  const [payTab, setPayTab] = useState<'gateway' | 'manual'>('manual');
  const [gatewayMethod, setGatewayMethod] = useState<GatewayPaymentMethod>('qris');
  const [midtransCharge, setMidtransCharge] = useState<MidtransChargeResult | null>(null);
  const [chargeLoading, setChargeLoading] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const fetchOrder = async (rawCode: string) => {
    const clean = normalizeCode(rawCode);
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getOrder(clean);
      setOrder(res.order);
      setSettings(res.settings);
      const gwEnabled = Boolean(res.midtransEnabled ?? bootstrap.gateways?.midtransEnabled);
      setMidtransEnabled(gwEnabled);
      if (gwEnabled && !res.order.paid && (res.order.price ?? 0) >= 1000) {
        setPayTab((prev) => prev || 'gateway');
      }
      setSenderName((prev) => prev || res.order.name);
      setPaidAmount(res.order.price != null ? String(res.order.price) : '');
      setRecentCodes((prev) => {
        const next = [res.order.code, ...prev.filter((c) => c !== res.order.code)].slice(0, 6);
        try {
          localStorage.setItem('intorma-recent-orders', JSON.stringify(next));
        } catch {}
        return next;
      });
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Pesanan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (codeParam) {
      setLookupInput(normalizeCode(codeParam));
      setMidtransCharge(null);
      void fetchOrder(codeParam);
    } else {
      setOrder(null);
      setError('');
      setMidtransCharge(null);
    }
  }, [codeParam]);

  useEffect(() => {
    if (!order || order.paid || !midtransEnabled || !midtransCharge) return;
    const timer = window.setInterval(() => {
      void api.checkMidtransStatus(order.code).then((res) => {
        if (res.paid) {
          showToast('Pembayaran otomatis terverifikasi lunas.', 'success');
          void fetchOrder(order.code);
        }
      }).catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [order?.code, order?.paid, midtransEnabled, midtransCharge?.transactionId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeCode(lookupInput);
    if (!clean) return;
    navigate(`/lacak/${clean}`);
  };

  const handleProofSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    const cleanSender = senderName.trim();
    const numAmount = Number(paidAmount.replace(/[^\d]/g, '')) || order.price || 0;

    if (cleanSender.length < 2) {
      showToast('Masukkan nama pengirim atau penyetor.', 'error');
      return;
    }
    if (numAmount <= 0) {
      showToast('Masukkan nominal pembayaran yang valid.', 'error');
      return;
    }

    const formatted = formatPaymentProofNote({
      method: payMethod,
      senderName: cleanSender,
      amount: numAmount,
      refCode: payRef,
      note: proofExtraNote,
    });

    setProofLoading(true);
    try {
      const res = await api.submitPaymentProof(order.code, formatted);
      setOrder(res.order);
      setPayRef('');
      setProofExtraNote('');
      showToast('Konfirmasi pembayaran terkirim ke admin.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim konfirmasi.', 'error');
    } finally {
      setProofLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || reviewComment.trim().length < 8) {
      showToast('Tulis ulasan minimal 8 karakter.', 'error');
      return;
    }
    try {
      await api.submitReview({
        orderCode: order.code,
        name: order.name,
        role: reviewRole.trim() || 'Pelanggan in.torma',
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewSubmitted(true);
      showToast('Terima kasih! Ulasanmu berhasil dikirim.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim ulasan.', 'error');
    }
  };

  const handleCopyCode = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.code);
      setCopiedCode(true);
      showToast(`Kode ${order.code} disalin.`, 'success');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const handleCreateMidtransCharge = async () => {
    if (!order) return;
    setChargeLoading(true);
    try {
      const result = await api.createMidtransCharge(order.code, gatewayMethod);
      setMidtransCharge(result);
      showToast('Tagihan Midtrans berhasil dibuat.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat tagihan Midtrans.', 'error');
    } finally {
      setChargeLoading(false);
    }
  };

  const handleCheckMidtransStatus = async () => {
    if (!order) return;
    setCheckingPayment(true);
    try {
      const res = await api.checkMidtransStatus(order.code);
      if (res.paid) {
        showToast('Pembayaran lunas terkonfirmasi otomatis.', 'success');
        await fetchOrder(order.code);
      } else {
        showToast(
          `Status Midtrans: ${res.transactionStatus || (res.pending ? 'menunggu pembayaran' : 'belum dibayar')}.`,
          'info',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memeriksa status Midtrans.', 'error');
    } finally {
      setCheckingPayment(false);
    }
  };

  const deadlineInfo = useMemo(
    () => (order ? deadlineBadgeInfo(order.deadline_at, order.status) : null),
    [order],
  );
  const parsedProof = useMemo(
    () => parsePaymentProofNote(order?.payment_proof_note),
    [order?.payment_proof_note],
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <GeistSection>
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            <p className="font-mono text-xs text-[var(--text-muted)]">Pelacakan Pesanan</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              Pantau progres &amp; status pembayaran.
            </h1>

            <form onSubmit={handleSearch} className="mt-6 flex flex-col gap-3 sm:flex-row max-w-2xl">
              <div className="relative flex-1">
                <label htmlFor="track-code" className="sr-only">
                  Kode pesanan
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]"
                />
                <input
                  id="track-code"
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                  placeholder="Masukkan kode pesanan (contoh: INT-011226001)"
                  className="comfort-target w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 py-2.5 font-mono text-sm uppercase text-[var(--text-primary)] placeholder:font-sans placeholder:normal-case placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
              <Button type="submit" size="lg">
                <span>Lacak Pesanan</span>
                <ArrowRight className="size-4" />
              </Button>
            </form>

            {recentCodes.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-muted)]">Terakhir dicek:</span>
                {recentCodes.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => navigate(`/lacak/${c}`)}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[var(--text-secondary)] hover:border-[#0070f3] hover:text-[#0070f3] cursor-pointer transition-colors"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        </GeistSection>

        <GeistSection subtle>
          <div className="p-6 sm:p-10">
            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : error ? (
              <ErrorState
                title="Pesanan tidak ditemukan"
                description={error}
                onRetry={() => codeParam && fetchOrder(codeParam)}
              />
            ) : !order ? (
              <EmptyState
                title="Masukkan kode pesanan di atas"
                description="Gunakan kode berformat INT-DDMMYY001 yang kamu terima setelah mengirim pesanan, atau pilih salah satu kode terakhir."
                actionLabel="Buat Pesanan Baru"
                onAction={() => navigate('/order')}
              />
            ) : (
              <div className="space-y-8">
                {/* Top Order Banner */}
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                          {order.code}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          aria-label="Salin kode pesanan"
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                        >
                          {copiedCode ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                          <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <StatusBadge status={order.status} />
                      </div>
                      <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
                        {order.service_label}
                      </h2>
                      <p className="mt-1 text-sm text-[var(--text-secondary)]">
                        Pemesan: <strong className="text-[var(--text-primary)]">{order.name}</strong>
                        {' · '}
                        Dibuat {jam(order.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <AppLink
                        href={`/nota/${order.code}`}
                        className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        <Printer className="size-3.5" />
                        <span>Lihat &amp; Cetak Nota</span>
                      </AppLink>
                      <a
                        href={waHref(
                          settings.waNumber,
                          `Halo in.torma, saya ingin menanyakan progres pesanan ${order.code} (${order.service_label}).`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="comfort-target inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-neutral-950 dark:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                      >
                        <span>Tanya via WhatsApp</span>
                        <ExternalLink className="size-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Branching Order Status Tree */}
                  <OrderStatusTree order={order} />

                  {deadlineInfo && (
                    <p className="mt-5 font-mono text-xs text-[var(--text-muted)]">
                      Target selesai: {tanggalJam(order.deadline_at)} ({deadlineInfo.label})
                    </p>
                  )}

                  {order.admin_note && (
                    <div className="mt-4 border-t border-[var(--border)] pt-4 text-sm">
                      <p className="font-mono text-xs text-[var(--text-muted)]">Catatan Studio</p>
                      <p className="mt-1 text-[var(--text-primary)]">{order.admin_note}</p>
                    </div>
                  )}
                </div>

                {/* Detail Grid */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left: Specs & Brief */}
                  <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 space-y-5">
                    <h3 className="font-display text-base font-semibold border-b border-[var(--border)] pb-3">
                      Rincian Biaya &amp; Spesifikasi
                    </h3>

                    {order.snapshot?.lines?.length ? (
                      <div className="space-y-2.5 text-sm">
                        {order.snapshot.lines.map((line, i) => (
                          <div key={i} className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-[var(--text-primary)]">{line.label}</p>
                              {line.detail && (
                                <p className="font-mono text-xs text-[var(--text-muted)]">{line.detail}</p>
                              )}
                            </div>
                            <span className="font-mono tabular-nums shrink-0">
                              {rupiah(line.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-[var(--text-muted)]">
                        Spesifikasi menyesuaikan catatan brief di bawah.
                      </p>
                    )}

                    {order.discount_amount > 0 && (
                      <div className="flex justify-between border-t border-[var(--border)] pt-3 text-sm text-emerald-600 dark:text-emerald-400">
                        <span>Diskon promo ({order.promo_code})</span>
                        <span className="font-mono tabular-nums">
                          −{rupiah(order.discount_amount)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-4">
                      <span className="text-sm font-medium">Total Tagihan</span>
                      <span className="font-mono text-xl font-semibold tabular-nums">
                        {order.price != null ? rupiah(order.price) : 'Menunggu konfirmasi'}
                      </span>
                    </div>

                    {order.brief && (
                      <div className="border-t border-[var(--border)] pt-4">
                        <p className="text-xs font-medium text-[var(--text-muted)]">Brief / Catatan Pemesan</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-[var(--text-secondary)]">
                          {order.brief}
                        </p>
                      </div>
                    )}

                    {(order.file_name || order.file_link) && (
                      <div className="border-t border-[var(--border)] pt-4 space-y-2">
                        {order.file_name && (
                          <div>
                            <p className="text-xs font-medium text-[var(--text-muted)]">File Terlampir</p>
                            <p className="mt-1 font-mono text-sm text-[var(--text-primary)]">
                              {order.file_name}
                            </p>
                          </div>
                        )}
                        {order.file_link && (
                          <div>
                            <p className="text-xs font-medium text-[var(--text-muted)]">Tautan File</p>
                            <a
                              href={order.file_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#0070f3] hover:underline break-all"
                            >
                              <span>{order.file_link}</span>
                              <ExternalLink className="size-3.5 shrink-0" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: Payment Module & Confirmation */}
                  <div className="lg:col-span-5 space-y-6">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                        <div className="flex items-center gap-2">
                          <CreditCard aria-hidden="true" className="size-4 text-[#0070f3]" />
                          <h3 className="font-display text-base font-semibold">Modul Pembayaran</h3>
                        </div>
                        <div className="flex items-center gap-3">
                          <ContextCard
                            triggerLabel="Info DP & Cek"
                            align="end"
                            eyebrow="Verifikasi Pembayaran"
                            title="Transfer Penuh atau DP 50%"
                            description="Setelah melakukan transfer atau QRIS, kirim nama pengirim agar admin studio dapat memverifikasi dan langsung memulai proses produksi."
                            meta={[
                              { label: 'Opsi pembayaran', value: 'BCA · QRIS · Tunai' },
                              { label: 'Estimasi cek', value: '± 5–15 menit' },
                            ]}
                          />
                          {/* Unboxed semantic payment status */}
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs font-medium ${
                              order.paid
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : order.payment_status === 'pending_review'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : order.payment_status === 'rejected'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {order.paid ? (
                              <CheckCircle2 className="size-3.5 shrink-0" />
                            ) : order.payment_status === 'rejected' ? (
                              <AlertCircle className="size-3.5 shrink-0" />
                            ) : (
                              <Clock className="size-3.5 shrink-0" />
                            )}
                            <span>
                              {order.paid
                                ? 'Lunas'
                                : order.payment_status === 'pending_review'
                                  ? 'Cek Bukti'
                                  : order.payment_status === 'rejected'
                                    ? 'Ditolak'
                                    : 'Belum Bayar'}
                            </span>
                          </span>
                        </div>
                      </div>

                      {order.paid ? (
                        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/[0.06] p-4 space-y-3">
                          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                            Pembayaran sebesar{' '}
                            <strong className="font-mono text-[var(--text-primary)]">{rupiah(order.price)}</strong>{' '}
                            telah diverifikasi admin. Nota resmi tersedia untuk diunduh atau dicetak.
                          </p>
                          <AppLink
                            href={`/nota/${order.code}`}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                          >
                            <Printer className="size-3.5" />
                            <span>Buka Nota Resmi Lunas</span>
                          </AppLink>
                        </div>
                      ) : (
                        <>
                          {midtransEnabled && (order.price ?? 0) >= 1000 && (
                            <div className="grid grid-cols-2 gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
                              <button
                                type="button"
                                onClick={() => setPayTab('gateway')}
                                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                                  payTab === 'gateway'
                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <Zap aria-hidden="true" className="size-3.5" />
                                <span>Otomatis</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPayTab('manual')}
                                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                                  payTab === 'manual'
                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <Building2 aria-hidden="true" className="size-3.5" />
                                <span>Manual Studio</span>
                              </button>
                            </div>
                          )}

                          {midtransEnabled && payTab === 'gateway' && (order.price ?? 0) >= 1000 ? (
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                                  Pilih Kanal Otomatis Midtrans
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                  {GATEWAY_PAYMENT_METHODS.map((m) => {
                                    const active = gatewayMethod === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => {
                                          setGatewayMethod(m.id);
                                          setMidtransCharge(null);
                                        }}
                                        className={`rounded-md border px-2.5 py-2 text-[11px] font-medium text-left transition-colors cursor-pointer ${
                                          active
                                            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                                            : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                                        }`}
                                      >
                                        {m.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {midtransCharge ? (
                                <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-mono font-semibold text-[var(--text-primary)] uppercase">
                                      {midtransCharge.bank || midtransCharge.method}
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                      Berlaku s.d. {tanggalJam(midtransCharge.expiresAt)}
                                    </span>
                                  </div>

                                  {midtransCharge.qrDataUrl && (
                                    <div className="flex flex-col items-center gap-2 rounded-md border border-[var(--border)] bg-white p-4">
                                      <img
                                        src={midtransCharge.qrDataUrl}
                                        alt={`QRIS ${order.code}`}
                                        className="size-44 object-contain"
                                      />
                                      <p className="font-mono text-xs text-neutral-800">
                                        Total: <strong>{rupiah(order.price)}</strong>
                                      </p>
                                    </div>
                                  )}

                                  {midtransCharge.vaNumber && (
                                    <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                                      <div>
                                        <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                                          Nomor Virtual Account {midtransCharge.bank || ''}
                                        </p>
                                        <p className="font-mono text-base font-semibold tracking-wide text-[var(--text-primary)]">
                                          {midtransCharge.vaNumber}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await navigator.clipboard.writeText(midtransCharge.vaNumber || '');
                                            showToast('Nomor VA disalin.', 'success');
                                          } catch {}
                                        }}
                                        className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                      >
                                        Salin
                                      </button>
                                    </div>
                                  )}

                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    loading={checkingPayment}
                                    onClick={handleCheckMidtransStatus}
                                    className="w-full"
                                  >
                                    <RefreshCw className="size-3.5" />
                                    <span>Cek Status Pembayaran Otomatis</span>
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={chargeLoading}
                                  onClick={handleCreateMidtransCharge}
                                  className="w-full"
                                >
                                  <Zap className="size-3.5" />
                                  <span>Buat Kode Bayar Otomatis ({rupiah(order.price)})</span>
                                </Button>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="space-y-2">
                                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                                  Pilih Metode Pembayaran
                                </p>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(
                                    [
                                      { id: 'bca', label: 'Transfer BCA', Icon: Building2 },
                                      { id: 'qris', label: 'QRIS Studio', Icon: QrCode },
                                      { id: 'tunai', label: 'Tunai Studio', Icon: Store },
                                    ] as const
                                  ).map(({ id, label, Icon }) => {
                                    const active = payMethod === id;
                                    return (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => setPayMethod(id)}
                                        className={`flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                          active
                                            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                                            : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                        }`}
                                      >
                                        <Icon aria-hidden="true" className="size-3.5" />
                                        <span className="whitespace-nowrap">{label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {payMethod === 'bca' && settings.enabled && (
                                <BcaBankCard
                                  compact
                                  bankName={settings.bankName}
                                  bankAccount={settings.bankAccount}
                                  bankHolder={settings.bankHolder}
                                />
                              )}

                              {payMethod === 'qris' && (
                                <StudioQrisCard
                                  code={order.code}
                                  amount={order.price}
                                  holder={settings.bankHolder}
                                />
                              )}

                              {payMethod === 'tunai' && (
                                <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-1.5 text-xs">
                                  <p className="font-semibold text-[var(--text-primary)]">
                                    Pembayaran Langsung di Studio
                                  </p>
                                  <p className="text-[var(--text-secondary)] leading-relaxed">
                                    Lakukan pembayaran tunai saat pengambilan atau konsultasi di meja kasir studio dengan menyebutkan kode{' '}
                                    <strong className="font-mono text-[var(--text-primary)]">
                                      {order.code}
                                    </strong>
                                    .
                                  </p>
                                </div>
                              )}

                              {order.payment_proof_note && (
                                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-1.5">
                                  <p className="font-medium text-amber-800 dark:text-amber-200">
                                    Konfirmasi Terakhir Tercatat
                                  </p>
                                  {parsedProof.isStructured ? (
                                    <p className="font-mono text-[11px] leading-relaxed text-amber-950 dark:text-amber-100">
                                      {[
                                        parsedProof.method,
                                        parsedProof.sender ? `a.n. ${parsedProof.sender}` : null,
                                        parsedProof.nominal,
                                        parsedProof.ref ? `Ref ${parsedProof.ref}` : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </p>
                                  ) : (
                                    <p className="text-amber-900 dark:text-amber-100 font-medium">
                                      {order.payment_proof_note}
                                    </p>
                                  )}
                                </div>
                              )}

                              <form onSubmit={handleProofSubmit} className="space-y-3 border-t border-[var(--border)] pt-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <FormField
                                    id="pay-sender"
                                    label="Nama Pengirim / Penyetor"
                                    required
                                  >
                                    <Input
                                      id="pay-sender"
                                      value={senderName}
                                      onChange={(e) => setSenderName(e.target.value)}
                                      placeholder="Mis. Nadia Kusuma"
                                    />
                                  </FormField>

                                  <FormField
                                    id="pay-nominal"
                                    label="Nominal Dibayar (Rp)"
                                    required
                                  >
                                    <Input
                                      id="pay-nominal"
                                      inputMode="numeric"
                                      value={paidAmount}
                                      onChange={(e) => setPaidAmount(e.target.value.replace(/[^\d]/g, ''))}
                                      placeholder="204000"
                                      className="font-mono"
                                    />
                                  </FormField>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <FormField
                                    id="pay-ref"
                                    label="No. Ref / Jam Transfer"
                                  >
                                    <Input
                                      id="pay-ref"
                                      value={payRef}
                                      onChange={(e) => setPayRef(e.target.value)}
                                      placeholder="Mis. 14:22 WIB / #8821"
                                      className="font-mono"
                                    />
                                  </FormField>

                                  <FormField
                                    id="pay-note"
                                    label="Catatan (opsional)"
                                  >
                                    <Input
                                      id="pay-note"
                                      value={proofExtraNote}
                                      onChange={(e) => setProofExtraNote(e.target.value)}
                                      placeholder="Mis. DP 50% / Lunas"
                                    />
                                  </FormField>
                                </div>

                                <Button type="submit" size="sm" loading={proofLoading} className="w-full">
                                  <Send className="size-3.5" />
                                  <span>Kirim Konfirmasi Pembayaran</span>
                                </Button>
                              </form>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {/* Review Box when order is completed */}
                    {order.status === 'selesai' && !reviewSubmitted && (
                      <form
                        onSubmit={handleReviewSubmit}
                        className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 space-y-4"
                      >
                        <h3 className="font-display text-base font-semibold">Beri Ulasan</h3>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setReviewRating(star)}
                              aria-label={`${star} bintang`}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`size-5 ${
                                  star <= reviewRating
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-neutral-300 dark:text-neutral-700'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <FormField id="review-role" label="Profesi / Usaha (opsional)">
                          <Input
                            id="review-role"
                            value={reviewRole}
                            onChange={(e) => setReviewRole(e.target.value)}
                            placeholder="Mis. Pemilik Brand Kopi"
                          />
                        </FormField>
                        <FormField id="review-comment" label="Pengalamanmu">
                          <Textarea
                            id="review-comment"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Bagaimana hasil desain atau cetaknya?"
                          />
                        </FormField>
                        <Button type="submit" size="sm" variant="secondary" className="w-full">
                          Kirim Ulasan
                        </Button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </GeistSection>
      </main>

      <Footer />
    </div>
  );
}
