import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
  Zap,
} from '../ui/d2-icons';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { copyFailureMessage, copyText } from '../../lib/clipboard';
import { rupiah, tanggalJam } from '../../lib/format';
import { GATEWAY_PAYMENT_METHODS, type GatewayPaymentMethod } from '../../lib/gateway-config';
import type { MidtransChargeResult, Order } from '../../lib/types';

interface MidtransCheckoutPanelProps {
  order: Order;
  gatewayMethod: GatewayPaymentMethod;
  onSelectMethod: (method: GatewayPaymentMethod) => void;
  midtransCharge: MidtransChargeResult | null;
  chargeError: string;
  chargeLoading: boolean;
  checkingPayment: boolean;
  autoOpenSnap: boolean;
  onSnapAutoOpened: () => void;
  onCreateCharge: () => void;
  onForceRefreshCharge: () => void;
  onCheckStatus: () => void;
  onSwitchManual: () => void;
  logoSrcMap: Record<string, string>;
}

const SAFE_MIDTRANS_URL_RE = /^https:\/\/app(?:\.sandbox)?\.midtrans\.com\//i;

function formatCountdown(msLeft: number): string {
  const clamped = Math.max(0, Math.floor(msLeft / 1000));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function segmentVa(va: string): string {
  return va.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

function paymentStepsFor(method: GatewayPaymentMethod): string[] {
  if (method === 'qris') {
    return [
      'Buka GoPay, OVO, DANA, ShopeePay, BCA Mobile, atau m-banking apa saja.',
      'Pilih menu Scan QR lalu arahkan kamera ke kode QR di atas (atau unggah gambar QRIS).',
      'Pastikan nama merchant dan nominal sudah sesuai, lalu konfirmasi bayar.',
      'Status pesanan di halaman ini otomatis berubah menjadi Lunas.',
    ];
  }
  const bankLabel = GATEWAY_PAYMENT_METHODS.find((m) => m.id === method)?.bank || 'Bank';
  return [
    `Buka aplikasi mobile banking ${bankLabel} atau ATM terdekat.`,
    'Pilih menu Transfer → Virtual Account / Pembayaran.',
    'Tempel atau masukkan nomor Virtual Account di atas.',
    'Periksa nama merchant & nominal lalu konfirmasi — status otomatis terverifikasi.',
  ];
}

export function MidtransCheckoutPanel({
  order,
  gatewayMethod,
  onSelectMethod,
  midtransCharge,
  chargeError,
  chargeLoading,
  checkingPayment,
  autoOpenSnap,
  onSnapAutoOpened,
  onCreateCharge,
  onForceRefreshCharge,
  onCheckStatus,
  onSwitchManual,
  logoSrcMap,
}: MidtransCheckoutPanelProps) {
  const { showToast } = useToast();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showGuide, setShowGuide] = useState(false);
  const [snapModalOpen, setSnapModalOpen] = useState(false);
  const [frameLoading, setFrameLoading] = useState(true);
  const [copiedField, setCopiedField] = useState<'va' | 'amount' | 'ref' | null>(null);

  const safeRedirectUrl =
    midtransCharge?.redirectUrl && SAFE_MIDTRANS_URL_RE.test(midtransCharge.redirectUrl)
      ? midtransCharge.redirectUrl
      : null;

  useEffect(() => {
    if (!midtransCharge) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [midtransCharge?.expiresAt, midtransCharge?.transactionId]);

  useEffect(() => {
    if (autoOpenSnap && safeRedirectUrl) {
      setFrameLoading(true);
      setSnapModalOpen(true);
      onSnapAutoOpened();
    }
  }, [autoOpenSnap, safeRedirectUrl, onSnapAutoOpened]);

  useEffect(() => {
    if (!snapModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSnapModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapModalOpen]);

  // Cegah overlay "Memuat..." macet selamanya bila cross-origin iframe menahan event onLoad.
  useEffect(() => {
    if (!snapModalOpen || !frameLoading) return;
    const timer = window.setTimeout(() => setFrameLoading(false), 3500);
    return () => window.clearTimeout(timer);
  }, [snapModalOpen, frameLoading]);

  const expiresMs = midtransCharge ? Date.parse(midtransCharge.expiresAt) : 0;
  const msLeft = midtransCharge && Number.isFinite(expiresMs) ? expiresMs - nowMs : 0;
  const expired = Boolean(midtransCharge && msLeft <= 0);
  const urgent = Boolean(midtransCharge && !expired && msLeft < 5 * 60_000);

  const selectedMeta = useMemo(
    () => GATEWAY_PAYMENT_METHODS.find((m) => m.id === gatewayMethod) ?? GATEWAY_PAYMENT_METHODS[0],
    [gatewayMethod],
  );
  const activeMeta = useMemo(
    () =>
      GATEWAY_PAYMENT_METHODS.find((m) => m.id === (midtransCharge?.method ?? gatewayMethod)) ??
      selectedMeta,
    [midtransCharge?.method, gatewayMethod, selectedMeta],
  );
  const steps = useMemo(() => paymentStepsFor(activeMeta.id), [activeMeta.id]);

  const handleCopy = async (value: string, field: 'va' | 'amount' | 'ref', label: string) => {
    const result = await copyText(value);
    if (result.ok) {
      setCopiedField(field);
      showToast(`${label} disalin.`, 'success');
      window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } else {
      showToast(copyFailureMessage(label.toLowerCase(), result), 'error');
    }
  };

  const handleDownloadQr = () => {
    if (!midtransCharge?.qrDataUrl) return;
    const link = document.createElement('a');
    link.href = midtransCharge.qrDataUrl;
    link.download = `QRIS-${order.code}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Gambar QRIS diunduh.', 'success');
  };

  return (
    <div className="space-y-3.5">
      {/* Pemilih kanal Obsidian Geist Nyx */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Metode otomatis
          </p>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
            <ShieldCheck aria-hidden="true" className="size-3 text-[var(--success)]" />
            Midtrans
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {GATEWAY_PAYMENT_METHODS.map((m) => {
            const active = gatewayMethod === m.id;
            const logo = logoSrcMap[m.id];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMethod(m.id)}
                aria-pressed={active}
                className={`group flex items-center gap-2.5 rounded-[6px] border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="flex h-7 w-12 shrink-0 items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-1.5">
                  {logo ? (
                    <img src={logo} alt="" className="max-h-4 w-auto max-w-full object-contain" />
                  ) : (
                    <QrCode aria-hidden="true" className="size-3.5 text-neutral-900" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-[var(--text-primary)]">
                    {m.kind === 'qris' ? 'QRIS Instant' : `${m.bank} Virtual Account`}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {m.kind === 'qris'
                      ? 'GoPay · OVO · DANA · Bank'
                      : m.id === 'bca_va'
                        ? 'Via Snap / Belum aktif langsung'
                        : 'Cek otomatis'}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'border-[var(--border-strong)] bg-transparent'
                  }`}
                >
                  {active && <Check className="size-2.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ringkasan tagihan aktif / modal checkout in-app */}
      {midtransCharge ? (
        <div className="overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]">
          {/* Header status + countdown live */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  expired ? 'bg-[var(--danger)]' : 'animate-pulse bg-[var(--accent)]'
                }`}
              />
              <span className="font-medium text-[var(--text-primary)]">
                {expired ? 'Tagihan kedaluwarsa' : 'Menunggu pembayaran'}
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                expired
                  ? 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
                  : urgent
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                    : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
              title={`Berlaku s.d. ${tanggalJam(midtransCharge.expiresAt)}`}
            >
              <Clock aria-hidden="true" className="size-3" />
              {expired ? '00:00' : formatCountdown(msLeft)}
            </span>
          </div>

          <div className="space-y-3 p-3.5">
            {/* Bar nominal & kode referensi */}
            <div className="grid grid-cols-1 gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Total bayar
                  </p>
                  <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                    {rupiah(order.price ?? 0)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(String(Math.round(order.price ?? 0)), 'amount', 'Nominal')}
                  aria-label="Salin nominal"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  {copiedField === 'amount' ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 sm:border-l sm:border-[var(--border)] sm:pl-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    ID transaksi
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                    {midtransCharge.orderIdUsed}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(midtransCharge.orderIdUsed, 'ref', 'ID transaksi')}
                  aria-label="Salin ID transaksi"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  {copiedField === 'ref' ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
                </button>
              </div>
            </div>

            {/* Mode Core API QRIS */}
            {midtransCharge.qrDataUrl && (
              <div className="flex flex-col items-center gap-3 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="rounded-[8px] border border-[var(--border)] bg-[var(--v2-bg-button-contrast)] p-3 shadow-[var(--v2-elevation-raised)]">
                  <img
                    src={midtransCharge.qrDataUrl}
                    alt={`QRIS ${order.code}`}
                    className="size-48 object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                  <Smartphone aria-hidden="true" className="size-3" />
                  <span>GoPay · OVO · DANA · ShopeePay · Semua m-Banking</span>
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={handleDownloadQr} className="w-full sm:w-auto">
                  <Download className="size-3.5" />
                  <span>Unduh Gambar QRIS</span>
                </Button>
              </div>
            )}

            {/* Mode Core API Virtual Account */}
            {midtransCharge.vaNumber && (
              <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Virtual Account {midtransCharge.bank || ''}
                    </p>
                    <p className="mt-1 break-all font-mono text-lg font-semibold tracking-[0.06em] tabular-nums text-[var(--text-primary)]">
                      {segmentVa(midtransCharge.vaNumber)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleCopy(midtransCharge.vaNumber || '', 'va', 'Nomor VA')}
                    className="shrink-0"
                  >
                    {copiedField === 'va' ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
                    <span>{copiedField === 'va' ? 'Disalin' : 'Salin'}</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Mode Snap In-App Checkout (tetap di dalam in.torma!) */}
            {safeRedirectUrl && (
              <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Checkout aman Midtrans siap dibuka di dalam aplikasi
                    </p>
                    <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                      Pilih GoPay QRIS, QRIS, Mandiri, BNI, BRI, Permata, atau CIMB Niaga langsung tanpa meninggalkan halaman pesanan ini.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['GoPay QRIS', 'QRIS', 'Mandiri VA', 'BNI VA', 'BRI VA', 'Permata VA'].map((pill) => (
                    <span
                      key={pill}
                      className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
                {!expired && (
                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setFrameLoading(true);
                        setSnapModalOpen(true);
                      }}
                      className="w-full"
                    >
                      <Lock className="size-3.5" />
                      <span>Buka Pembayaran In-App ({rupiah(order.price ?? 0)})</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={chargeLoading}
                      onClick={onForceRefreshCharge}
                      className="w-full"
                    >
                      <Zap className="size-3.5" />
                      <span>Muat Ulang dengan QRIS / VA Custom</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Panduan langkah bayar untuk QRIS/VA Core API */}
            {!safeRedirectUrl && (
              <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg)]">
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  aria-expanded={showGuide}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>Cara bayar ({activeMeta.label})</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`size-4 transition-transform ${showGuide ? 'rotate-180' : ''}`}
                  />
                </button>
                {showGuide && (
                  <ol className="space-y-1.5 border-t border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)] list-decimal list-inside">
                    {steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {/* Aksi cek status / buat ulang */}
            {expired ? (
              <Button
                type="button"
                size="sm"
                loading={chargeLoading}
                onClick={onCreateCharge}
                className="w-full"
              >
                <Zap className="size-3.5" />
                <span>Buat Ulang Tagihan ({rupiah(order.price ?? 0)})</span>
              </Button>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={checkingPayment}
                  onClick={onCheckStatus}
                  className="flex-1"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Cek Status Sekarang</span>
                </Button>
                {safeRedirectUrl && (
                  <a
                    href={safeRedirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Tab Baru</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {chargeError && (
            <div
              role="alert"
              className="space-y-1.5 rounded-[6px] border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2.5 text-xs leading-relaxed text-[var(--text-primary)]"
            >
              <p className="break-words">{chargeError}</p>
              <button
                type="button"
                onClick={onSwitchManual}
                className="font-medium text-[var(--accent)] underline underline-offset-2 cursor-pointer"
              >
                Beralih ke Transfer Manual
              </button>
            </div>
          )}
          <Button
            type="button"
            size="sm"
            loading={chargeLoading}
            onClick={onCreateCharge}
            className="w-full"
          >
            <Zap className="size-3.5" />
            <span>Bayar Otomatis ({rupiah(order.price ?? 0)})</span>
          </Button>
          <p className="text-center font-mono text-[10px] text-[var(--text-muted)]">
            Verifikasi lunas otomatis tiap 5 detik · Terenkripsi oleh Midtrans
          </p>
        </div>
      )}

      {/* Modal Checkout Midtrans In-App (Obsidian Frame) */}
      {snapModalOpen && safeRedirectUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pembayaran ${order.code}`}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSnapModalOpen(false);
          }}
        >
          <div className="flex h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[14px] border border-[var(--border-strong)] bg-[#0b0b0d] shadow-[var(--v2-elevation-floating)] sm:h-[min(740px,90dvh)] sm:rounded-[12px]">
            {/* Top bar Obsidian branded */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[#0e0e11] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img src="/int.svg" alt="in.torma" className="size-5 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    Pembayaran {order.code}
                  </p>
                  <p className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    <span className="text-[var(--text-primary)]">{rupiah(order.price ?? 0)}</span>
                    <span>·</span>
                    <span className={urgent ? 'text-amber-400' : ''}>
                      {expired ? 'Kedaluwarsa' : formatCountdown(msLeft)}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <a
                  href={safeRedirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka di tab baru"
                  aria-label="Buka pembayaran di tab baru"
                  className="inline-flex size-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="size-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setSnapModalOpen(false)}
                  aria-label="Tutup jendela pembayaran"
                  className="inline-flex size-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Area checkout Midtrans embedded */}
            <div className="relative flex-1 bg-[var(--v2-bg-layer-01)]">
              {frameLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0b0b0d] text-xs text-[var(--text-muted)]">
                  <RefreshCw className="size-5 animate-spin text-[var(--accent)]" />
                  <span>Memuat kanal pembayaran aman…</span>
                </div>
              )}
              <iframe
                src={safeRedirectUrl}
                title={`Checkout Midtrans ${order.code}`}
                onLoad={() => setFrameLoading(false)}
                allow="payment"
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            </div>

            {/* Footer live auto-check + fallback */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[#0e0e11] px-4 py-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                <span className="size-1.5 animate-pulse rounded-full bg-[var(--success)]" />
                Otomatis cek status tiap 5 dtk
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={safeRedirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
                >
                  Tidak tampil? Buka tab baru
                </a>
                <button
                  type="button"
                  onClick={onCheckStatus}
                  disabled={checkingPayment}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {checkingPayment ? 'Mengecek…' : 'Cek sekarang'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
