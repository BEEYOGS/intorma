import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Maximize2,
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
import { resolveQrisCheckoutMode, resolveQrisUrgencyLevel } from '../../lib/qris';
import { DIALOG_FOCUSABLE_SELECTOR, resolveDialogTabTarget } from '../../lib/dialog-focus';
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
const DEFAULT_QR_TTL_MS = 60 * 60_000;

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
      'Pastikan nama merchant in.torma dan nominal sudah sesuai, lalu konfirmasi bayar.',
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
  const [qrisModalOpen, setQrisModalOpen] = useState(false);
  const [frameLoading, setFrameLoading] = useState(true);
  const [copiedField, setCopiedField] = useState<'va' | 'amount' | 'ref' | null>(null);
  const lastAutoOpenedTxRef = useRef<string | null>(null);
  const initialTotalMsRef = useRef<number>(DEFAULT_QR_TTL_MS);
  const qrisDialogRef = useRef<HTMLDivElement>(null);
  const snapDialogRef = useRef<HTMLDivElement>(null);

  const safeRedirectUrl =
    midtransCharge?.redirectUrl && SAFE_MIDTRANS_URL_RE.test(midtransCharge.redirectUrl)
      ? midtransCharge.redirectUrl
      : null;

  const hasQr = Boolean(midtransCharge?.qrDataUrl || midtransCharge?.qrString);
  const hasVa = Boolean(midtransCharge?.vaNumber);
  // Mode checkout (paritas Blood WASM `intorma_qris_checkout_mode`):
  // 1 = QR-only custom, 2 = VA custom, 3 = Snap fallback, 0 = belum dibuat
  const checkoutMode = resolveQrisCheckoutMode(hasQr, hasVa, Boolean(safeRedirectUrl));

  useEffect(() => {
    if (!midtransCharge) {
      setQrisModalOpen(false);
      lastAutoOpenedTxRef.current = null;
      return;
    }
    const now = Date.now();
    setNowMs(now);
    const exp = Date.parse(midtransCharge.expiresAt);
    if (Number.isFinite(exp) && exp > now) {
      initialTotalMsRef.current = Math.max(60_000, exp - now);
    }
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [midtransCharge?.expiresAt, midtransCharge?.transactionId]);

  // Buka modal QRIS-only otomatis begitu kode QR siap agar pelanggan fokus scan.
  useEffect(() => {
    if (checkoutMode === 1 && midtransCharge?.transactionId) {
      if (lastAutoOpenedTxRef.current !== midtransCharge.transactionId) {
        lastAutoOpenedTxRef.current = midtransCharge.transactionId;
        setQrisModalOpen(true);
      }
    }
  }, [checkoutMode, midtransCharge?.transactionId]);

  useEffect(() => {
    if (autoOpenSnap && safeRedirectUrl && checkoutMode === 3) {
      setFrameLoading(true);
      setSnapModalOpen(true);
      onSnapAutoOpened();
    }
  }, [autoOpenSnap, safeRedirectUrl, checkoutMode, onSnapAutoOpened]);

  const modalOpen = qrisModalOpen || snapModalOpen;

  // Fokus keyboard di dalam modal: fokus awal, jebakan Tab/Shift+Tab,
  // kunci gulir body, tombol Escape, lalu kembalikan fokus ke pemicu semula.
  useEffect(() => {
    if (!modalOpen) return;
    const dialog = qrisModalOpen ? qrisDialogRef.current : snapDialogRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = (): HTMLElement[] =>
      dialog
        ? Array.from(dialog.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR)).filter(
            (el) => el.getClientRects().length > 0,
          )
        : [];

    const initialTarget =
      dialog?.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? focusable()[0] ?? dialog;
    initialTarget?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSnapModalOpen(false);
        setQrisModalOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (items.length === 0) {
        e.preventDefault();
        dialog?.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const activeIndex = active ? items.indexOf(active) : -1;
      const nextIndex = resolveDialogTabTarget(items.length, activeIndex, e.shiftKey);
      if (nextIndex !== null) {
        e.preventDefault();
        items[nextIndex]?.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [modalOpen, qrisModalOpen, snapModalOpen]);

  // Cegah overlay "Memuat..." macet selamanya bila cross-origin iframe menahan event onLoad.
  useEffect(() => {
    if (!snapModalOpen || !frameLoading) return;
    const timer = window.setTimeout(() => setFrameLoading(false), 3500);
    return () => window.clearTimeout(timer);
  }, [snapModalOpen, frameLoading]);

  const expiresMs = midtransCharge ? Date.parse(midtransCharge.expiresAt) : 0;
  const msLeft = midtransCharge && Number.isFinite(expiresMs) ? expiresMs - nowMs : 0;
  const secondsLeft = Math.floor(msLeft / 1000);
  // Tingkat urgensi (paritas Blood WASM `intorma_qris_urgency_level`): 0 normal, 1 <5m, 2 habis
  const urgencyLevel = midtransCharge ? resolveQrisUrgencyLevel(secondsLeft) : 0;
  const expired = urgencyLevel === 2;
  const urgent = urgencyLevel === 1;
  const progressPct = midtransCharge
    ? Math.max(0, Math.min(100, (msLeft / Math.max(1, initialTotalMsRef.current)) * 100))
    : 0;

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
    if (!midtransCharge?.qrDataUrl) {
      showToast('Gunakan screenshot untuk menyimpan QR ini.', 'info');
      return;
    }
    const link = document.createElement('a');
    link.href = midtransCharge.qrDataUrl;
    link.download = `QRIS-${order.code}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Gambar QRIS diunduh.', 'success');
  };

  const renderQrGraphic = (sizePx: number) => {
    if (midtransCharge?.qrDataUrl) {
      return (
        <img
          src={midtransCharge.qrDataUrl}
          alt={`QRIS ${order.code}`}
          style={{ width: sizePx, height: sizePx }}
          className={`object-contain transition-all duration-200 ${expired ? 'blur-sm opacity-35' : ''}`}
        />
      );
    }
    if (midtransCharge?.qrString) {
      return (
        <div className={expired ? 'blur-sm opacity-35' : ''}>
          <QRCodeSVG
            value={midtransCharge.qrString}
            size={sizePx}
            level="M"
            bgColor="#ffffff"
            fgColor="#09090b"
            includeMargin={false}
          />
        </div>
      );
    }
    return null;
  };

  const timerBarColor = expired
    ? 'bg-[var(--v2-danger-fg)]'
    : urgent
      ? 'bg-[var(--v2-warning-fg)]'
      : 'bg-[var(--v2-success-fg)]';

  return (
    <div className="space-y-3.5">
      {/* Pemilih kanal pembayaran otomatis */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-muted)]">
            Metode otomatis
          </p>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--v2-text-muted)]">
            <ShieldCheck aria-hidden="true" className="size-3 text-[var(--v2-success-fg)]" />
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
                className={`group flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[6px] border-[0.5px] px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/50'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-02)]'
                }`}
              >
                <span className="flex h-7 w-12 shrink-0 items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-1.5">
                  {logo ? (
                    <img src={logo} alt="" className="max-h-4 w-auto max-w-full object-contain" />
                  ) : (
                    <QrCode aria-hidden="true" className="size-3.5 text-[#111111]" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">
                    {m.kind === 'qris' ? 'QRIS Instant' : `${m.bank} Virtual Account`}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-[var(--v2-text-faint)]">
                    {m.kind === 'qris'
                      ? 'Langsung tampil kode QR'
                      : 'Cek otomatis'}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    active
                      ? 'border-[var(--v2-bg-accent)] bg-[var(--v2-bg-accent)] text-white'
                      : 'border-[var(--v2-border-strong)] bg-transparent'
                  }`}
                >
                  {active && <Check className="size-2.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ringkasan tagihan aktif */}
      {midtransCharge ? (
        <div className="overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]">
          {/* Header status + countdown */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  expired ? 'bg-[var(--v2-danger-fg)]' : 'animate-pulse bg-[var(--v2-success-fg)]'
                }`}
              />
              <span className="font-medium text-[var(--v2-text-base)]">
                {expired ? 'Tagihan kedaluwarsa' : 'Menunggu pembayaran'}
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                expired
                  ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                  : urgent
                    ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
              }`}
              title={`Berlaku s.d. ${tanggalJam(midtransCharge.expiresAt)}`}
            >
              <Clock aria-hidden="true" className="size-3" />
              {expired ? '00:00' : formatCountdown(msLeft)}
            </span>
          </div>

          {/* Linear progress bar */}
          <div className="h-[2px] w-full bg-[var(--v2-bg-layer-02)]">
            <div
              className={`h-full transition-all duration-700 ${timerBarColor}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="space-y-3 p-3.5">
            {/* Mode 1: Pure QRIS-only inline plate */}
            {checkoutMode === 1 && (
              <div className="flex flex-col items-center gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4">
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
                      Total bayar QRIS
                    </p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-[var(--v2-success-fg)]">
                      {rupiah(order.price ?? 0)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-[4px] bg-white px-2 py-1">
                    <img src="/logos/qris.svg" alt="QRIS" className="h-3.5 w-auto object-contain" />
                  </span>
                </div>

                <div className="qris-plate-wrap">
                  <span aria-hidden="true" className="qris-corner qris-corner-tl" />
                  <span aria-hidden="true" className="qris-corner qris-corner-tr" />
                  <span aria-hidden="true" className="qris-corner qris-corner-bl" />
                  <span aria-hidden="true" className="qris-corner qris-corner-br" />
                  <div className="relative flex flex-col items-center rounded-[6px] bg-white p-3">
                    {renderQrGraphic(188)}
                    <p className="mt-2 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#111111]">
                      IN.TORMA · {order.code}
                    </p>
                    {expired && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[6px] bg-black/55 p-3 text-center">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-white">
                          QR Kedaluwarsa
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex w-full flex-wrap items-center justify-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                  <Smartphone aria-hidden="true" className="size-3" />
                  <span>GoPay · OVO · DANA · ShopeePay · Semua m-Banking</span>
                </div>

                <div className="grid w-full grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    disabled={expired}
                    className="oc-btn oc-btn-primary h-11 px-3 text-xs font-semibold disabled:opacity-50"
                  >
                    <Download className="size-3.5" />
                    <span>Simpan QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrisModalOpen(true)}
                    className="oc-btn oc-btn-neutral h-11 px-3 text-xs font-medium"
                  >
                    <Maximize2 className="size-3.5" />
                    <span>Perbesar QR</span>
                  </button>
                </div>
              </div>
            )}

            {/* Mode 2: Custom Virtual Account */}
            {checkoutMode === 2 && midtransCharge.vaNumber && (
              <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                      Virtual Account {midtransCharge.bank || ''}
                    </p>
                    <p className="mt-1 break-all font-mono text-lg font-semibold tracking-[0.06em] tabular-nums text-[var(--v2-text-base)]">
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
                    {copiedField === 'va' ? <Check className="size-3.5 text-[var(--v2-success-fg)]" /> : <Copy className="size-3.5" />}
                    <span>{copiedField === 'va' ? 'Disalin' : 'Salin'}</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Bar nominal & referensi */}
            {checkoutMode !== 1 && (
              <div className="grid grid-cols-1 gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                      Total bayar
                    </p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[var(--v2-text-base)]">
                      {rupiah(order.price ?? 0)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(String(Math.round(order.price ?? 0)), 'amount', 'Nominal')}
                    aria-label="Salin nominal"
                    className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]"
                  >
                    {copiedField === 'amount' ? <Check className="size-3.5 text-[var(--v2-success-fg)]" /> : <Copy className="size-3.5" />}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 sm:border-l sm:border-[var(--v2-border-muted)] sm:pl-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                      ID transaksi
                    </p>
                    <p className="truncate font-mono text-xs text-[var(--v2-text-muted)]">
                      {midtransCharge.orderIdUsed}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(midtransCharge.orderIdUsed, 'ref', 'ID transaksi')}
                    aria-label="Salin ID transaksi"
                    className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]"
                  >
                    {copiedField === 'ref' ? <Check className="size-3.5 text-[var(--v2-success-fg)]" /> : <Copy className="size-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {/* Mode 3: Restricted Snap fallback (terkunci ke kanal yang dipilih) */}
            {checkoutMode === 3 && safeRedirectUrl && (
              <div className="space-y-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3.5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--v2-text-base)]">
                    {activeMeta.id === 'qris'
                      ? 'Jendela QRIS siap dibuka'
                      : `Checkout ${activeMeta.bank || 'Bank'} siap dibuka`}
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                    {activeMeta.id === 'qris'
                      ? 'Kanal QRIS terkunci langsung tanpa daftar metode bank lain.'
                      : 'Tetap di dalam halaman pesanan ini tanpa berpindah aplikasi.'}
                  </p>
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
                      <span>
                        {activeMeta.id === 'qris'
                          ? `Buka QRIS (${rupiah(order.price ?? 0)})`
                          : `Buka Pembayaran (${rupiah(order.price ?? 0)})`}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={chargeLoading}
                      onClick={onForceRefreshCharge}
                      className="w-full"
                    >
                      <QrCode className="size-3.5" />
                      <span>Coba Muat QR Langsung</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Panduan langkah bayar */}
            {checkoutMode !== 3 && (
              <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  aria-expanded={showGuide}
                  className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
                >
                  <span>Cara bayar ({activeMeta.label})</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`size-4 transition-transform ${showGuide ? 'rotate-180' : ''}`}
                  />
                </button>
                {showGuide && (
                  <ol className="list-inside list-decimal space-y-1.5 border-t border-[var(--v2-border-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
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
                <span>Buat Ulang {activeMeta.id === 'qris' ? 'QRIS' : 'Tagihan'} ({rupiah(order.price ?? 0)})</span>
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
                    className="oc-btn oc-btn-neutral inline-flex h-8 items-center justify-center gap-1.5 px-3 text-xs font-medium"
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
              className="space-y-1.5 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs leading-relaxed text-[var(--v2-danger-fg)]"
            >
              <p className="break-words">{chargeError}</p>
              <button
                type="button"
                onClick={onSwitchManual}
                className="cursor-pointer font-medium text-[var(--v2-text-base)] underline underline-offset-2"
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
            {gatewayMethod === 'qris' ? <QrCode className="size-3.5" /> : <Zap className="size-3.5" />}
            <span>
              {gatewayMethod === 'qris'
                ? `Tampilkan QRIS (${rupiah(order.price ?? 0)})`
                : `Bayar Otomatis (${rupiah(order.price ?? 0)})`}
            </span>
          </Button>
          <p className="text-center font-mono text-[10px] text-[var(--v2-text-faint)]">
            Verifikasi lunas otomatis tiap 5 detik · Terenkripsi oleh Midtrans
          </p>
        </div>
      )}

      {/* Modal QRIS-Only Focus (Obsidian dark modal + pure white QR plate) */}
      {qrisModalOpen && checkoutMode === 1 && midtransCharge && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Scan QRIS ${order.code}`}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrisModalOpen(false);
          }}
        >
          <div
            ref={qrisDialogRef}
            tabIndex={-1}
            className="w-full max-w-[400px] overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-base)]"
          >
            {/* Header ringkas */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="shrink-0 rounded-[4px] bg-white px-2 py-1">
                  <img src="/logos/qris.svg" alt="QRIS" className="h-3.5 w-auto object-contain" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--v2-text-base)]">
                    Scan untuk bayar
                  </p>
                  <p className="truncate font-mono text-[10px] text-[var(--v2-text-faint)]">
                    in.torma · {order.code}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-dialog-initial-focus
                onClick={() => setQrisModalOpen(false)}
                aria-label="Tutup jendela QRIS"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Linear timer bar */}
            <div className="h-[2px] w-full bg-[var(--v2-bg-layer-02)]">
              <div
                className={`h-full transition-all duration-700 ${timerBarColor}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Body fokus QR */}
            <div className="space-y-4 p-5">
              {/* Bar nominal & timer */}
              <div className="flex items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] px-3.5 py-2.5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--v2-text-faint)]">
                    Nominal
                  </p>
                  <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
                    {rupiah(order.price ?? 0)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(String(Math.round(order.price ?? 0)), 'amount', 'Nominal')}
                    aria-label="Salin nominal"
                    className="oc-btn oc-btn-neutral h-9 px-2.5 font-mono text-[11px]"
                  >
                    {copiedField === 'amount' ? (
                      <Check className="size-3.5 text-[var(--v2-success-fg)]" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    <span>{copiedField === 'amount' ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              {/* Piringan QR putih kontras tinggi + sudut scan viewfinder */}
              <div className="flex flex-col items-center">
                <div className="qris-plate-wrap">
                  <span aria-hidden="true" className="qris-corner qris-corner-tl" />
                  <span aria-hidden="true" className="qris-corner qris-corner-tr" />
                  <span aria-hidden="true" className="qris-corner qris-corner-bl" />
                  <span aria-hidden="true" className="qris-corner qris-corner-br" />
                  <div className="relative flex flex-col items-center rounded-[6px] bg-white p-4">
                    {renderQrGraphic(240)}
                    <div className="mt-2.5 flex w-full items-center justify-between gap-2 border-t border-black/10 pt-2 font-mono text-[10px] text-[#111111]">
                      <span className="font-semibold">IN.TORMA STUDIO</span>
                      <span className="tabular-nums text-black/60">{order.code}</span>
                    </div>
                    {expired && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-[6px] bg-black/65 p-4 text-center">
                        <p className="text-xs font-semibold text-white">QRIS Kedaluwarsa</p>
                        <button
                          type="button"
                          onClick={onCreateCharge}
                          className="oc-btn oc-btn-primary h-10 px-4 text-xs font-semibold"
                        >
                          <RefreshCw className="size-3.5" />
                          <span>Buat QRIS Baru</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="mt-3 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                  <Clock aria-hidden="true" className="size-3.5" />
                  <span>
                    {expired ? 'Waktu habis' : `Berlaku ${formatCountdown(msLeft)}`}
                  </span>
                </p>
              </div>

              {/* Aksi utama */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={expired}
                  className="oc-btn oc-btn-primary h-11 px-3 text-xs font-semibold disabled:opacity-50"
                >
                  <Download className="size-3.5" />
                  <span>Simpan QRIS</span>
                </button>
                <button
                  type="button"
                  onClick={onCheckStatus}
                  disabled={checkingPayment}
                  className="oc-btn oc-btn-neutral h-11 px-3 text-xs font-medium disabled:opacity-50"
                >
                  <RefreshCw className={`size-3.5 ${checkingPayment ? 'animate-spin' : ''}`} />
                  <span>{checkingPayment ? 'Mengecek…' : 'Cek Status'}</span>
                </button>
              </div>
            </div>

            {/* Footer status live */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] px-4 py-2.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 animate-pulse rounded-full bg-[var(--v2-success-fg)]" />
                Otomatis cek status tiap 5 dtk
              </span>
              <span>Semua e-Wallet &amp; Bank</span>
            </div>
          </div>
        </div>
      )}

      {/* Modal Checkout Midtrans Snap (terkunci ke kanal yang dipilih) */}
      {snapModalOpen && safeRedirectUrl && checkoutMode === 3 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pembayaran ${order.code}`}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSnapModalOpen(false);
          }}
        >
          <div
            ref={snapDialogRef}
            tabIndex={-1}
            className="flex h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] sm:h-[min(700px,90dvh)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img src="/icon.svg" alt="in.torma" className="size-5 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--v2-text-base)]">
                    {activeMeta.id === 'qris' ? `QRIS · ${order.code}` : `Pembayaran ${order.code}`}
                  </p>
                  <p className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                    <span className="text-[var(--v2-text-base)]">{rupiah(order.price ?? 0)}</span>
                    <span>·</span>
                    <span className={urgent ? 'text-[var(--v2-warning-fg)]' : ''}>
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
                  className="inline-flex size-9 items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
                >
                  <ExternalLink className="size-3.5" />
                </a>
                <button
                  type="button"
                  data-dialog-initial-focus
                  onClick={() => setSnapModalOpen(false)}
                  aria-label="Tutup jendela pembayaran"
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="relative flex-1 bg-[var(--v2-bg-layer-01)]">
              {frameLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[var(--v2-bg-deep)] text-xs text-[var(--v2-text-muted)]">
                  <RefreshCw className="size-5 animate-spin text-[var(--v2-text-accent)]" />
                  <span>Memuat {activeMeta.id === 'qris' ? 'QRIS' : 'pembayaran'} aman…</span>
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-4 py-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                <span className="size-1.5 animate-pulse rounded-full bg-[var(--v2-success-fg)]" />
                Otomatis cek status tiap 5 dtk
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={safeRedirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--v2-text-muted)] underline underline-offset-2 hover:text-[var(--v2-text-base)]"
                >
                  Tab baru
                </a>
                <button
                  type="button"
                  onClick={onCheckStatus}
                  disabled={checkingPayment}
                  className="cursor-pointer font-medium text-[var(--v2-text-accent)] hover:underline disabled:opacity-50"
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
