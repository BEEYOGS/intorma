import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Receipt,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Store,
  UserRound,
  Zap,
} from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { BcaBankCard } from '../../components/ui/BcaBankCard';
import { ContextCard } from '../../components/ui/ContextCard';
import { ReviewForm } from '../../components/ui/ReviewForm';
import { buildReorderHref } from '../../lib/reorder';
import {
  CANCEL_REASON_MAX,
  CANCEL_REASON_MIN,
  cancelReasonError,
} from '../../lib/cancellation';
import { OrderStatusTree } from '../../components/ui/OrderStatusTree';
import { OrderConversation } from '../../components/ui/OrderConversation';
import { MidtransCheckoutPanel } from '../../components/payment/MidtransCheckoutPanel';
import { OrderProofPanel } from '../../components/ui/OrderProofPanel';
import { ProductionProgressCard } from '../../components/ui/ProductionProgressCard';
import { PushNotifications } from '../../components/ui/PushNotifications';
import { AppLink, useApp } from '../../lib/router';
import { prependUnique, readStringList, STORAGE_KEYS } from '../../lib/local-store';
import { api, getSavedCustomer, setSavedCustomer } from '../../lib/api';
import { isOrderOwnedBy } from '../../lib/customer';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import {
  deadlineBadgeInfo,
  formatWaDisplay,
  isValidCode,
  formatIdInput,
  jam,
  normalizeCode,
  normalizeWA,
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
import { buildPreviewQrisPayload } from '../../lib/qris';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Textarea } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useLiveNow } from '../../lib/use-live-now';
import { GeistSection } from '../../components/ui/GeistGrid';
import { useToast } from '../../components/ui/Toast';
import { QRCodeSVG } from 'qrcode.react';
import type {
  CustomerLookupKind,
  CustomerOrderMatch,
  CustomerProfile,
  MidtransChargeResult,
  Order,
  PaymentSettings,
} from '../../lib/types';

function StudioQrisCard({
  code,
  amount,
  holder,
}: {
  code: string;
  amount: number | null;
  holder: string;
}) {
  const { showToast } = useToast();
  const [copiedAmount, setCopiedAmount] = useState(false);
  const qrisPayload = useMemo(
    () =>
      buildPreviewQrisPayload({
        merchantName: holder || 'INTORMA STUDIO',
        city: 'SINGKAWANG',
        amount,
        reference: code,
      }),
    [holder, amount, code],
  );

  const handleCopyAmount = async () => {
    if (amount == null) return;
    const result = await copyText(String(Math.round(amount)));
    if (result.ok) {
      setCopiedAmount(true);
      showToast('Nominal pembayaran disalin.', 'success');
      window.setTimeout(() => setCopiedAmount(false), 1800);
    }
  };

  return (
    <div className="overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      <div className="flex items-center justify-between gap-3 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-4 py-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
            QRIS Studio · Scan untuk bayar
          </p>
          <p className="mt-0.5 truncate text-[13px] font-semibold text-[var(--v2-text-base)]">
            {holder} · in.torma
          </p>
        </div>
        <div className="shrink-0 rounded-[4px] bg-white px-2.5 py-1">
          <img
            src="/logos/qris.svg"
            alt="Logo QRIS"
            className="h-3.5 w-auto object-contain"
          />
        </div>
      </div>

      <div className="flex flex-col items-center gap-4 p-5">
        <div className="qris-plate-wrap">
          <span aria-hidden="true" className="qris-corner qris-corner-tl" />
          <span aria-hidden="true" className="qris-corner qris-corner-tr" />
          <span aria-hidden="true" className="qris-corner qris-corner-bl" />
          <span aria-hidden="true" className="qris-corner qris-corner-br" />
          <div className="flex flex-col items-center rounded-[6px] bg-white p-3.5">
            <QRCodeSVG
              value={qrisPayload}
              size={188}
              level="M"
              bgColor="#ffffff"
              fgColor="#09090b"
              includeMargin={false}
            />
            <p className="mt-2 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#111111]">
              IN.TORMA · {code}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3.5 py-2.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
              Nominal Pembayaran
            </p>
            <p className="font-mono text-base font-semibold tabular-nums text-[var(--v2-success-fg)]">
              {amount != null ? rupiah(amount) : 'Sesuai nota'}
            </p>
          </div>
          {amount != null && (
            <button
              type="button"
              onClick={() => void handleCopyAmount()}
              className="oc-btn oc-btn-neutral h-9 px-2.5 font-mono text-[11px]"
            >
              {copiedAmount ? (
                <Check className="size-3.5 text-[var(--v2-success-fg)]" />
              ) : (
                <Copy className="size-3.5" />
              )}
              <span>{copiedAmount ? 'Disalin' : 'Salin'}</span>
            </button>
          )}
        </div>

        <p className="text-center text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          Scan via BCA Mobile, GoPay, OVO, DANA, atau ShopeePay, lalu kirim nama pengirim di bawah.
        </p>
      </div>
    </div>
  );
}

const PAYMENT_LOGO_SRC: Record<string, string> = {
  qris: '/logos/qris.svg',
  bca: '/logos/bca.svg',
  bca_va: '/logos/bca.svg',
  bni_va: '/logos/bni.svg',
  bri_va: '/logos/bri.svg',
  permata_va: '/logos/permata.svg',
};

function PaymentLogo({ id, className = 'h-5' }: { id: string; className?: string }) {
  const src = PAYMENT_LOGO_SRC[id];
  if (!src) return null;
  return (
    <span className="flex h-9 w-full items-center justify-center rounded-[4px] bg-white px-2">
      <img src={src} alt="" className={`${className} w-auto max-w-full object-contain`} />
    </span>
  );
}

export function TrackPage({ codeParam }: { codeParam?: string }) {
  const { navigate, bootstrap } = useApp();
  const { showToast } = useToast();

  const [lookupInput, setLookupInput] = useState(codeParam || '');
  const [recentCodes, setRecentCodes] = useState<string[]>(() =>
    readStringList(STORAGE_KEYS.recentOrders),
  );
  // Kode pesanan yang butuh bukti nomor WA pemesan sebelum bisa dibuka.
  const [pendingCode, setPendingCode] = useState('');
  const [waProofInput, setWaProofInput] = useState('');
  const [waProofError, setWaProofError] = useState('');

  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>(bootstrap.settings);
  const [loading, setLoading] = useState(false);
   const [error, setError] = useState('');
 const [customer, setCustomer] = useState<CustomerProfile | null>(null);
 const [knownCustomer, setKnownCustomer] = useState<{ name: string; wa: string } | null>(() =>
 getSavedCustomer(),
 );
 const [matches, setMatches] = useState<CustomerOrderMatch[] | null>(null);
 const [lookupKind, setLookupKind] = useState<CustomerLookupKind | null>(null);
 const [lookupLoading, setLookupLoading] = useState(false);
 const [lookupError, setLookupError] = useState('');
 const [lastLookup, setLastLookup] = useState('');

  const [payMethod, setPayMethod] = useState<PaymentMethod>('bca');
  const [senderName, setSenderName] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [proofExtraNote, setProofExtraNote] = useState('');
  const [proofLoading, setProofLoading] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);

  const [copiedCode, setCopiedCode] = useState(false);

  const [midtransEnabled, setMidtransEnabled] = useState(Boolean(bootstrap.gateways?.midtransEnabled));
  const [payTab, setPayTab] = useState<'gateway' | 'manual'>('manual');
  const [gatewayMethod, setGatewayMethod] = useState<GatewayPaymentMethod>('qris');
  const [midtransCharge, setMidtransCharge] = useState<MidtransChargeResult | null>(null);
  const [autoOpenSnap, setAutoOpenSnap] = useState(false);
  const [chargeError, setChargeError] = useState('');
  const [chargeLoading, setChargeLoading] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const fetchOrder = async (rawCode: string, customerWa?: string) => {
    const clean = normalizeCode(rawCode);
    if (!clean) return;
    // Bukti kepemilikan: nomor WA dari form atau identitas pelanggan yang tersimpan.
    const proofWa = normalizeWA(customerWa ?? getSavedCustomer()?.wa ?? '');
    setLoading(true);
 setLookupError('');
 setMatches(null);
 setLookupKind(null);
    setError('');
    setPendingCode('');
    try {
      const res = await api.getOrder(clean, proofWa || undefined);
      setOrder(res.order);
      setSettings(res.settings);
      const gwEnabled = Boolean(res.midtransEnabled ?? bootstrap.gateways?.midtransEnabled);
      setMidtransEnabled(gwEnabled);
      if (gwEnabled && !res.order.paid && (res.order.price ?? 0) >= 1000) {
        setPayTab('gateway');
        // Pulihkan tagihan pending (QR/VA) setelah reload agar pelanggan tidak perlu membuat ulang.
        void api.checkMidtransStatus(res.order.code, res.order.wa).then((status) => {
          if (status.paid) {
            void fetchOrder(res.order.code, res.order.wa);
            return;
          }
          if (status.charge && !status.expired) {
            setMidtransCharge(status.charge);
            setGatewayMethod(status.charge.method);
          } else if (status.expired) {
            setMidtransCharge(null);
          }
        }).catch(() => {});
      } else if (!gwEnabled) {
        setPayTab('manual');
      }
      setSenderName((prev) => prev || res.order.name);
      setPaidAmount(res.order.price != null ? String(res.order.price) : '');
 setCustomer(res.customer ?? null);
 if (proofWa && isOrderOwnedBy(res.order, proofWa)) {
 const identity = { name: res.customer?.name || res.order.name, wa: res.order.wa };
 setSavedCustomer(identity);
 setKnownCustomer(identity);
 }
 setMatches(null);
 setLookupKind(null);
 setLookupError('');
      // Ditulis lewat jalur yang sama dengan pembacaannya, jadi data yang
      // rusak diperbaiki alih-alih menggagalkan penyimpanan.
      setRecentCodes(prependUnique(STORAGE_KEYS.recentOrders, res.order.code, { limit: 6 }));
    } catch (err) {
      setOrder(null);
      setCustomer(null);
      setPendingCode(clean);
      setWaProofError('');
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
 setCustomer(null);
 setError('');
 setMatches(null);
 setLookupKind(null);
 setLookupError('');
 setMidtransCharge(null);
 }
  }, [codeParam]);

  useEffect(() => {
    if (!order || order.paid || !midtransEnabled || !midtransCharge) return;
    const timer = window.setInterval(() => {
      void api.checkMidtransStatus(order.code, order.wa).then((res) => {
        if (res.paid) {
          showToast('Pembayaran otomatis terverifikasi lunas.', 'success');
          void fetchOrder(order.code);
        } else if (res.expired) {
          setMidtransCharge(null);
          showToast('Tagihan Midtrans kedaluwarsa. Silakan buat kode bayar baru.', 'info');
        }
      }).catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [order?.code, order?.paid, midtransEnabled, midtransCharge?.transactionId]);

 const runLookup = async (raw: string) => {
 const clean = raw.trim();
 if (clean.length < 2) {
 setLookupError('Masukkan kode pesanan atau nomor WhatsApp.');
 return;
 }
 setLookupLoading(true);
 setLookupError('');
 setLookupKind(null);
 setMatches(null);
 try {
 const res = await api.lookupCustomer(clean);
 if (res.matches.length === 1) {
 const target = res.matches[0];
 if (res.customer?.wa) {
 const identity = { name: res.customer.name, wa: res.customer.wa };
 setCustomer(res.customer);
 setSavedCustomer(identity);
 setKnownCustomer(identity);
 }
 navigate(`/lacak/${target.code}`);
 return;
 }
 setLastLookup(clean);
 if (res.matches.length > 1) {
 setMatches(res.matches);
 setLookupKind(res.kind);
 setOrder(null);
 setCustomer(null);
 setError('');
 } else {
 setLookupError(
 res.notice ||
 `Belum ada pesanan yang cocok dengan "${clean}". Periksa lagi kode atau nomor WhatsApp.`,
 );
 }
 } catch (err) {
 setLookupError(err instanceof Error ? err.message : 'Gagal mencari pesanan.');
 } finally {
 setLookupLoading(false);
 }
 };

 const handleSearch = (e: React.FormEvent) => {
 e.preventDefault();
 const raw = lookupInput.trim();
 if (!raw) return;
 const code = normalizeCode(raw);
 if (isValidCode(code)) {
 setMatches(null);
 setLookupKind(null);
 setLookupError('');
 navigate(`/lacak/${code}`);
 return;
 }
 void runLookup(raw);
 };

 const handleWaProof = (e: React.FormEvent) => {
 e.preventDefault();
 const wa = normalizeWA(waProofInput);
 if (!wa) {
 setWaProofError('Masukkan nomor WhatsApp yang dipakai saat memesan.');
 return;
 }
 setWaProofError('');
 void fetchOrder(pendingCode, wa);
 };

 const handleKnownCustomer = () => {
 if (!knownCustomer?.wa) return;
 setLookupInput(knownCustomer.wa);
 void runLookup(knownCustomer.wa);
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
      const res = await api.submitPaymentProof(order.code, formatted, order.wa);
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

  const handleCancelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    const reason = cancelReason.trim();
    const reasonError = cancelReasonError(reason);
    if (reasonError) {
      showToast(reasonError, 'error');
      return;
    }
    setCancelLoading(true);
    try {
      const res = await api.requestOrderCancellation(order.code, reason, order.wa);
      setOrder(res.order);
      setCancelOpen(false);
      setCancelReason('');
      showToast('Permintaan pembatalan terkirim. Admin akan meninjau pesanan ini.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim permintaan pembatalan.', 'error');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!order) return;
    // Dulu `catch {}`: tombol "Salin kode" diam saja bila browser menolak
    // clipboard, dan pengguna tidak tahu kodenya belum tersalin.
    const result = await copyText(order.code);
    if (result.ok) {
      setCopiedCode(true);
      showToast(`Kode ${order.code} disalin.`, 'success');
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      showToast(copyFailureMessage('kode pesanan', result), 'error');
    }
  };

  const handleCreateMidtransCharge = async (forceNew = false) => {
    if (!order) return;
    setChargeLoading(true);
    setChargeError('');
    try {
      const result = await api.createMidtransCharge(order.code, gatewayMethod, order.wa, forceNew);
      setMidtransCharge(result);
      if (result.redirectUrl) {
        setAutoOpenSnap(true);
      } else {
        setAutoOpenSnap(false);
      }
      showToast(
        result.viaSnap
          ? 'Checkout aman Midtrans siap dibuka di dalam aplikasi.'
          : 'Tagihan Midtrans berhasil dibuat.',
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat tagihan Midtrans.';
      setChargeError(msg);
      showToast(msg, 'error');
    } finally {
      setChargeLoading(false);
    }
  };

  const handleCheckMidtransStatus = async () => {
    if (!order) return;
    setCheckingPayment(true);
    try {
      const res = await api.checkMidtransStatus(order.code, order.wa);
      if (res.paid) {
        showToast('Pembayaran lunas terkonfirmasi otomatis.', 'success');
        await fetchOrder(order.code);
      } else if (res.expired) {
        setMidtransCharge(null);
        showToast('Tagihan Midtrans sudah kedaluwarsa. Buat kode bayar baru.', 'info');
      } else {
        if (res.charge) setMidtransCharge(res.charge);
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

  const liveNow = useLiveNow(30_000);
  const deadlineInfo = useMemo(
    () => (order ? deadlineBadgeInfo(order.deadline_at, order.status, liveNow) : null),
    [order, liveNow],
  );
  const parsedProof = useMemo(
    () => parsePaymentProofNote(order?.payment_proof_note),
    [order?.payment_proof_note],
  );
  const reorderService = order
    ? bootstrap.services.find((service) => service.id === order.service_id)
    : undefined;
  const reorderHref =
    order && reorderService && bootstrap.settings.reorderEnabled
      ? buildReorderHref(reorderService, order)
      : null;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell py-6 md:py-7">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                  <AppLink href="/" className="hover:text-[var(--v2-text-base)]">
                    Beranda
                  </AppLink>
                  <span aria-hidden="true">/</span>
                  <span className="text-[var(--v2-text-muted)]">Lacak</span>
                </nav>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                  Lacak pesanan
                </h1>
                <p className="mt-1 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                  Pantau progres produksi dan status pembayaran lewat kode <span className="font-mono">INT-…</span> atau nomor WhatsApp.
                </p>

                <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <label htmlFor="track-query" className="sr-only">
                      Kode pesanan atau nomor WhatsApp
                    </label>
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-[var(--v2-text-muted)]"
                    />
                    <input
                      id="track-query"
                      type="text"
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value)}
                      placeholder="Kode INT-… atau nomor WhatsApp"
                      className="oc-input h-11 pl-10 pr-4 text-sm"
                    />
                  </div>
                  <button type="submit" disabled={lookupLoading} className="oc-btn oc-btn-primary h-11 shrink-0 px-5 text-xs font-semibold">
                    <span>{lookupLoading ? 'Mencari…' : 'Lacak pesanan'}</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </button>
                </form>

                <p className="mt-2.5 max-w-2xl text-[11px] leading-relaxed text-[var(--v2-text-faint)]">
                  Pesanan hanya bisa dilihat oleh pemilik kode atau nomor WhatsApp terkait.
                </p>

                {knownCustomer && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex max-w-full items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-1.5 text-[var(--v2-text-muted)]">
                      <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Lanjutkan sebagai
                        <strong className="ml-1 font-semibold text-[var(--v2-text-base)]">
                          {knownCustomer.name}
                        </strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleKnownCustomer}
                      className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs"
                    >
                      Lacak pesanan saya
                    </button>
                  </div>
                )}

                {recentCodes.length > 0 && (
                  <div className="mt-4 flex flex-col gap-2 text-xs sm:flex-row sm:flex-wrap sm:items-center">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)] shrink-0">
                      Terakhir dicek
                    </span>
                    <div className="-mx-3 flex flex-nowrap items-center gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                      {recentCodes.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => navigate('/lacak/' + c)}
                          className="chip comfort-target shrink-0 font-mono text-[11px] cursor-pointer"
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden lg:col-span-5 lg:block">
                <div className="card p-5 md:p-6">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                    Yang bisa kamu lihat
                  </p>
                  <ul className="mt-4 space-y-3 text-[13px] text-[var(--v2-text-muted)]">
                    {[
                      'Status tiap tahap produksi',
                      'Rincian biaya & status pembayaran',
                      'Nota PDF siap diunduh',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]">
                          <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[var(--v2-bg-deep)]">
          <div className="shell py-8 md:py-10">
 {lookupLoading ? (
 <LoadingSkeleton rows={3} />
 ) : matches && matches.length > 0 ? (
 <div className="space-y-4">
 <div className="flex flex-wrap items-end justify-between gap-3">
 <div>
 <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
 Hasil pencarian {lookupKind === 'wa' ? 'nomor WA' : 'kode'}
 </p>
 <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
 {matches.length} pesanan ditemukan
 </h2>
 <p className="mt-1 text-[13px] text-[var(--v2-text-muted)]">
 Pilih pesanan untuk melihat status, pembayaran, dan progresnya.
 </p>
 </div>
 <Button
 variant="secondary"
 size="sm"
 onClick={() => {
 setMatches(null);
 setLookupKind(null);
 }}
 >
 Tutup
 </Button>
 </div>

 <div className="space-y-3">
 {matches.map((m) => (
 <AppLink
 key={m.code}
 href={`/lacak/${m.code}`}
 className="card flex items-center justify-between gap-4 p-4 transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-row-hover)]"
 >
 <div className="min-w-0">
 <div className="flex flex-wrap items-center gap-2">
 <span className="font-mono text-sm font-semibold tabular-nums">{m.code}</span>
 <span className="inline-flex max-w-[12rem] items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 text-[11px] font-medium text-[var(--v2-text-base)]">
 <UserRound className="size-3 shrink-0" aria-hidden="true" />
 <span className="truncate">{m.customer_name}</span>
 </span>
 <StatusBadge status={m.status} compact />
 </div>
 <p className="mt-1 truncate text-[13px] text-[var(--v2-text-base)]">{m.service_label}</p>
 <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">
 Dibuat {tanggalJam(m.created_at)} · {m.paid ? 'Lunas' : rupiah(m.price)}
 </p>
 </div>
 <ArrowRight className="size-4 shrink-0 text-[var(--v2-text-faint)]" aria-hidden="true" />
 </AppLink>
 ))}
 </div>
 </div>
 ) : loading ? (
 <LoadingSkeleton rows={4} />
 ) : lookupError ? (
 <ErrorState
 title="Belum ditemukan"
 description={lookupError}
 onRetry={() => void runLookup(lastLookup || lookupInput)}
 />
 ) : error ? (
 <div className="space-y-6">
 <ErrorState
 title="Pesanan belum bisa dibuka"
 description={error}
 onRetry={() => codeParam && fetchOrder(codeParam)}
 />
 {pendingCode && (
 <form onSubmit={handleWaProof} className="max-w-md space-y-3 card p-5">
 <FormField
 id="track-proof-wa"
 label="Nomor WhatsApp pemesan"
 hint={`Masukkan nomor yang dipakai saat memesan ${pendingCode}.`}
 >
 <Input
 id="track-proof-wa"
 type="tel"
 inputMode="tel"
 value={waProofInput}
 onChange={(e) => setWaProofInput(e.target.value)}
 placeholder="081234567890"
 />
 </FormField>
 {waProofError && (
 <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">{waProofError}</p>
 )}
 <Button type="submit" loading={loading}>Buka pesanan</Button>
 </form>
 )}
 </div>
 ) : !order ? (
              <div className="grid items-start gap-4 lg:grid-cols-2">
                <div className="card p-6 md:p-8">
                  <span className="inline-flex size-10 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]">
                    <Search aria-hidden="true" className="size-4" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                    Belum ada pesanan yang dibuka.
                  </h2>
                  <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                    Setelah mencari, status pesanan akan tampil di sini. Kamu bisa kembali kapan
                    saja dengan kode atau nomor WhatsApp yang sama.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <AppLink href="/order" className="oc-btn oc-btn-primary h-10 px-4 text-xs font-semibold">
                      Buat pesanan baru
                    </AppLink>
                    <a
                      href={waHref(
                        bootstrap.settings.waNumber,
                        'Halo in.torma, saya ingin bertanya tentang status pesanan saya.',
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oc-btn oc-btn-neutral h-10 px-4 text-xs"
                    >
                      Tanya via WhatsApp
                    </a>
                  </div>
                </div>
                <div className="card p-6 md:p-8">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                    Cara melacak
                  </p>
                  <ol className="mt-4 space-y-4">
                    {[
                      'Salin kode pesanan dari WhatsApp atau halaman konfirmasi.',
                      'Tempel di kolom pencarian, lalu tekan Lacak pesanan.',
                      'Lihat status, rincian biaya, dan unduh nota PDF.',
                    ].map((step, index) => (
                      <li key={step} className="flex gap-3">
                        <span className="pt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                          {step}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
 ) : (
              <div className="space-y-8">
                {/* Top Order Banner */}
                <div className="card p-6">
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
                          className="comfort-target inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 text-[11px] text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
                        >
                          {copiedCode ? <Check className="size-3 text-[var(--v2-success-fg)]" /> : <Copy className="size-3" />}
                          <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <StatusBadge status={order.status} />
 <span
 title={`${customer?.name || order.name}${customer?.wa ? ` · ${formatWaDisplay(customer.wa)}` : ''}`}
 className="inline-flex max-w-[16rem] items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 text-xs font-medium text-[var(--v2-text-base)]"
 >
 <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
 <span className="truncate">{customer?.name || order.name}</span>
 {customer && customer.orders > 1 && (
 <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-1.5 py-px font-mono text-[10px] font-semibold tabular-nums text-[var(--v2-text-accent)]">
 {customer.orders}×
 </span>
 )}
 </span>
                      </div>
                      <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                        {order.service_label}
                      </h2>
                      <p className="mt-1 text-[13px] text-[var(--v2-text-muted)]">
                        Pemesan: <strong className="font-medium text-[var(--v2-text-base)]">{order.name}</strong>
                        {' · '}
                        Dibuat {jam(order.created_at)}
                      </p>
                    </div>

                    <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                      <AppLink
                        href={`/nota/${order.code}`}
                        className="comfort-target inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3.5 text-xs font-medium text-[var(--v2-text-base)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-03)]"
                      >
                        <Receipt className="size-3.5" />
                        <span>Lihat &amp; Cetak Nota</span>
                      </AppLink>
                      {reorderHref && (
                        <AppLink
                          href={reorderHref}
                          className="comfort-target inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3.5 text-xs font-medium text-[var(--v2-text-base)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-03)]"
                        >
                          <RotateCw className="size-3.5" />
                          <span>Pesan Lagi</span>
                        </AppLink>
                      )}
                      <a
                        href={waHref(
                          settings.waNumber,
                          `Halo in.torma, saya ingin menanyakan progres pesanan ${order.code} (${order.service_label}).`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="oc-btn oc-btn-primary comfort-target col-span-2 min-h-10 px-3.5 text-xs font-semibold sm:col-span-1"
                      >
                        <span>Tanya via WhatsApp</span>
                        <ExternalLink className="size-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Branching Order Status Tree */}
                  <OrderStatusTree order={order} />

                  <ProductionProgressCard order={order} className="mt-5" />

                  {deadlineInfo && (
                    <p className="mt-5 font-mono text-xs text-[var(--v2-text-muted)]">
                      Target selesai: {tanggalJam(order.deadline_at)} ({deadlineInfo.label})
                    </p>
                  )}

                  {order.admin_note && (
                    <div className="mt-4 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4 text-sm">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                        Catatan Studio
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[var(--v2-text-base)]">
                        {order.admin_note}
                      </p>
                    </div>
                  )}
                </div>

                <PushNotifications context="customer" customerWa={order.wa} />

                {/* Detail Grid */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Left: Specs & Brief */}
                  <div className="lg:col-span-7 card p-5 sm:p-6 space-y-5">
                    <h3 className="border-b-[0.5px] border-[var(--v2-border-muted)] pb-3 text-[15px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">
                      Rincian Biaya &amp; Spesifikasi
                    </h3>

                    {order.snapshot?.lines?.length ? (
                      <div className="space-y-2.5 text-[13px]">
                        {order.snapshot.lines.map((line, i) => (
                          <div key={i} className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-[var(--v2-text-base)]">{line.label}</p>
                              {line.detail && (
                                <p className="font-mono text-[11px] text-[var(--v2-text-faint)]">{line.detail}</p>
                              )}
                            </div>
                            <span className="shrink-0 font-mono tabular-nums text-[var(--v2-text-base)]">
                              {rupiah(line.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[13px] text-[var(--v2-text-muted)]">
                        Spesifikasi menyesuaikan catatan brief di bawah.
                      </p>
                    )}

                    {order.discount_amount > 0 && (
                      <div className="flex justify-between border-t-[0.5px] border-[var(--v2-border-muted)] pt-3 text-[13px] text-[var(--v2-success-fg)]">
                        <span>Diskon promo ({order.promo_code})</span>
                        <span className="font-mono tabular-nums">
                          −{rupiah(order.discount_amount)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline justify-between border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
                      <span className="text-[13px] font-medium text-[var(--v2-text-muted)]">Total Tagihan</span>
                      <span className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                        {order.price != null ? rupiah(order.price) : 'Menunggu konfirmasi'}
                      </span>
                    </div>

                    {order.brief && (
                      <div className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                          Brief / Catatan Pemesan
                        </p>
                        <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                          {order.brief}
                        </p>
                      </div>
                    )}

                    {(order.file_name || order.file_link) && (
                      <div className="space-y-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
                        {order.file_name && (
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                              File Terlampir
                            </p>
                            <p className="mt-1 font-mono text-[13px] text-[var(--v2-text-base)]">
                              {order.file_name}
                            </p>
                          </div>
                        )}
                        {order.file_link && (
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                              Tautan File
                            </p>
                            <a
                              href={order.file_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1.5 break-all text-[13px] text-[var(--v2-text-accent)] hover:underline"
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
                    <div className="card p-4 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] pb-3">
                        <div className="flex items-center gap-2">
                          <CreditCard aria-hidden="true" className="size-4 text-[var(--v2-text-faint)]" />
                          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">
                            Modul Pembayaran
                          </h3>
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
                            className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
                              order.paid
                                ? 'text-[var(--v2-success-fg)]'
                                : order.payment_status === 'pending_review'
                                  ? 'text-[var(--v2-warning-fg)]'
                                  : order.payment_status === 'rejected'
                                    ? 'text-[var(--v2-danger-fg)]'
                                    : 'text-[var(--v2-text-muted)]'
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
                        <div className="space-y-3 rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]/60 p-4">
                          <p className="text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                            Pembayaran sebesar{' '}
                            <strong className="font-mono text-[var(--v2-text-base)]">{rupiah(order.price)}</strong>{' '}
                            telah diverifikasi admin. Nota resmi tersedia untuk diunduh atau dicetak.
                          </p>
                          <AppLink
                            href={`/nota/${order.code}`}
                            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-bg-layer-01)] px-4 text-xs font-medium text-[var(--v2-success-fg)] transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                          >
                            <Receipt className="size-3.5" />
                            <span>Buka Nota Resmi Lunas</span>
                          </AppLink>
                        </div>
                      ) : (
                        <>
                          {midtransEnabled && (order.price ?? 0) >= 1000 && (
                            <div className="grid grid-cols-2 gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5">
                              <button
                                type="button"
                                onClick={() => setPayTab('gateway')}
                                aria-pressed={payTab === 'gateway'}
                                className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] px-3 text-xs font-medium transition-colors ${
                                  payTab === 'gateway'
                                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                                }`}
                              >
                                <Zap aria-hidden="true" className="size-3.5" />
                                <span>Otomatis</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPayTab('manual')}
                                aria-pressed={payTab === 'manual'}
                                className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] px-3 text-xs font-medium transition-colors ${
                                  payTab === 'manual'
                                    ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                                }`}
                              >
                                <Building2 aria-hidden="true" className="size-3.5" />
                                <span>Manual</span>
                              </button>
                            </div>
                          )}

                          {midtransEnabled && payTab === 'gateway' && (order.price ?? 0) >= 1000 ? (
                            <MidtransCheckoutPanel
                              order={order}
                              gatewayMethod={gatewayMethod}
                              onSelectMethod={(method) => {
                                setGatewayMethod(method);
                                setMidtransCharge(null);
                                setChargeError('');
                                setAutoOpenSnap(false);
                              }}
                              midtransCharge={midtransCharge}
                              chargeError={chargeError}
                              chargeLoading={chargeLoading}
                              checkingPayment={checkingPayment}
                              autoOpenSnap={autoOpenSnap}
                              onSnapAutoOpened={() => setAutoOpenSnap(false)}
                              onCreateCharge={() => void handleCreateMidtransCharge(false)}
                              onForceRefreshCharge={() => void handleCreateMidtransCharge(true)}
                              onCheckStatus={() => void handleCheckMidtransStatus()}
                              onSwitchManual={() => setPayTab('manual')}
                              logoSrcMap={PAYMENT_LOGO_SRC}
                            />
                          ) : (
                            <>
                              <div className="space-y-2">
                                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                                  Pilih Metode Pembayaran
                                </p>
                                <div
                                  role="group"
                                  aria-label="Metode pembayaran"
                                  className="grid grid-cols-3 gap-2"
                                >
                                  {(
                                    [
                                      { id: 'bca', label: 'Transfer BCA' },
                                      { id: 'qris', label: 'QRIS' },
                                      { id: 'tunai', label: 'Tunai' },
                                    ] as const
                                  ).map(({ id, label }) => {
                                    const active = payMethod === id;
                                    return (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => setPayMethod(id)}
                                        aria-label={label}
                                        aria-pressed={active}
                                        title={label}
                                        className={`flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[6px] border-[0.5px] px-2 py-2 transition-colors ${
                                          active
                                            ? 'border-[var(--v2-bg-accent)] bg-[var(--v2-info-bg)] text-[var(--v2-text-base)]'
                                            : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                                        }`}
                                      >
                                        {id === 'tunai' ? (
                                          <span className="flex h-9 w-full items-center justify-center">
                                            <Store aria-hidden="true" className="size-5" />
                                          </span>
                                        ) : (
                                          <PaymentLogo id={id} />
                                        )}
                                        <span className="text-[11px] font-medium leading-none">
                                          {label}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {payMethod === 'bca' && settings.enabled && (
                                <div className="-mx-3.5 sm:mx-0">
                                  <BcaBankCard
                                    compact
                                    bankName={settings.bankName}
                                    bankAccount={settings.bankAccount}
                                    bankHolder={settings.bankHolder}
                                  />
                                </div>
                              )}

                              {payMethod === 'qris' && (
                                <StudioQrisCard
                                  code={order.code}
                                  amount={order.price}
                                  holder={settings.bankHolder}
                                />
                              )}

                              {payMethod === 'tunai' && (
                                <div className="space-y-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)] p-4 text-xs">
                                  <p className="font-semibold text-[var(--v2-text-base)]">
                                    Pembayaran Langsung di Studio
                                  </p>
                                  <p className="leading-relaxed text-[var(--v2-text-muted)]">
                                    Lakukan pembayaran tunai saat pengambilan atau konsultasi di meja kasir studio dengan menyebutkan kode{' '}
                                    <strong className="font-mono text-[var(--v2-text-base)]">
                                      {order.code}
                                    </strong>
                                    .
                                  </p>
                                </div>
                              )}

                              {order.payment_proof_note && (
                                <div className="space-y-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]/60 p-3.5 text-xs">
                                  <p className="font-medium text-[var(--v2-warning-fg)]">
                                    Konfirmasi Terakhir Tercatat
                                  </p>
                                  {parsedProof.isStructured ? (
                                    <p className="font-mono text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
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
                                    <p className="text-[var(--v2-warning-fg)] font-medium">
                                      {order.payment_proof_note}
                                    </p>
                                  )}
                                </div>
                              )}

                              <form onSubmit={handleProofSubmit} className="space-y-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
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
                                      value={formatIdInput(paidAmount)}
                                      onChange={(e) => setPaidAmount(e.target.value.replace(/[^\d]/g, ''))}
                                      placeholder="204.000"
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

                    {/* Permintaan pembatalan: pelanggan mengirim alasan, admin meninjau. */}
                    {order.status !== 'selesai' && order.status !== 'batal' && (
                      <div className="card p-5 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]">
                            <AlertTriangle aria-hidden="true" className="size-4" />
                          </span>
                          <div>
                            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">
                              Pembatalan Pesanan
                            </h3>
                            <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                              {order.cancel_requested_at
                                ? 'Permintaan Anda sudah diterima dan sedang ditinjau admin studio.'
                                : 'Perlu membatalkan? Kirim alasan singkat, admin akan menghubungi Anda untuk konfirmasi.'}
                            </p>
                          </div>
                        </div>

                        {order.cancel_requested_at ? (
                          <div className="space-y-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]/60 p-3.5 text-xs">
                            <p className="font-medium text-[var(--v2-warning-fg)]">
                              Menunggu tinjauan admin
                            </p>
                            <p className="text-[var(--v2-text-muted)]">
                              Diajukan {tanggalJam(order.cancel_requested_at)}
                            </p>
                            {order.cancel_reason && (
                              <p className="whitespace-pre-line text-[var(--v2-text-base)]">
                                “{order.cancel_reason}”
                              </p>
                            )}
                            <p className="text-[var(--v2-text-faint)]">
                              Status pesanan tidak berubah sampai admin menyetujui pembatalan.
                            </p>
                          </div>
                        ) : cancelOpen ? (
                          <form onSubmit={handleCancelRequest} className="space-y-3">
                            <FormField id="cancel-reason" label="Alasan pembatalan" required>
                              <Textarea
                                id="cancel-reason"
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value.slice(0, CANCEL_REASON_MAX))}
                                placeholder="Mis. perubahan konsep mendadak, jadwal acara bergeser, atau kebutuhan batal karena anggaran."
                                autoFocus
                              />
                            </FormField>
                            {order.paid && (
                              <p className="rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]/60 p-3 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                                Pesanan ini sudah lunas. Jika disetujui, admin akan menghubungi Anda untuk proses pengembalian dana atau kredit produksi.
                              </p>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                                {cancelReason.trim().length}/{CANCEL_REASON_MAX}
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setCancelOpen(false);
                                    setCancelReason('');
                                  }}
                                >
                                  Batal
                                </Button>
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="danger"
                                  loading={cancelLoading}
                                  disabled={cancelReason.trim().length < CANCEL_REASON_MIN}
                                >
                                  <Send className="size-3.5" />
                                  <span>Kirim Permintaan</span>
                                </Button>
                              </div>
                            </div>
                          </form>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setCancelOpen(true)}
                            className="w-full"
                          >
                            <span>Ajukan Pembatalan</span>
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Ulasan hanya bisa ditulis untuk pesanan selesai; admin memoderasi sebelum tampil. */}
                    {order.status === 'selesai' && (
                      <ReviewForm
                        orderCode={order.code}
                        customerWa={order.wa}
                        defaultName={order.name}
                      />
                    )}
                  </div>
                </div>

                <OrderProofPanel key={order.code} order={order} viewer="customer" />

                <OrderConversation order={order} viewer="customer" />
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
