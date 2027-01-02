import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  HardDrive,
  Link2,
  Loader2,
  MessageCircle,
  RefreshCw,
  Settings2,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api, getAdminToken, isAdminAuthError } from '../../lib/api';
import { digitsOnly, formatIdInput } from '../../lib/format';
import { AppLink } from '../../lib/router';
import type {
  AdminIntegrationsStatus,
  IntegrationCategory,
  IntegrationProviderItem,
  IntegrationStatus,
  IntegrationTestResult,
} from '../../lib/types';

const STATUS_META: Record<
  IntegrationStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  connected: {
    label: 'Terhubung',
    badgeClass:
      'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
    dotClass: 'bg-[var(--v2-success-fg)]',
  },
  degraded: {
    label: 'Terbatas / Cek',
    badgeClass:
      'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
    dotClass: 'bg-[var(--v2-warning-fg)]',
  },
  error: {
    label: 'Bermasalah',
    badgeClass:
      'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
    dotClass: 'bg-[var(--v2-danger-fg)]',
  },
  unconfigured: {
    label: 'Belum diatur',
    badgeClass:
      'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]',
    dotClass: 'bg-[var(--v2-text-faint)]',
  },
};

const CATEGORY_LABEL: Record<IntegrationCategory | 'all', string> = {
  all: 'Semua',
  core: 'Inti',
  messaging: 'Pesan & WA',
  payment: 'Pembayaran',
  storage: 'Penyimpanan',
  shipping: 'Pengiriman',
  email: 'Email',
  ocr: 'OCR',
  observability: 'Monitoring',
};

const PRIORITY_STYLE: Record<IntegrationProviderItem['priority'], string> = {
  active:
    'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]',
  P0: 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
  P1: 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]',
  P2: 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]',
};

function CategoryIcon({ category }: { category: IntegrationCategory }) {
  if (category === 'core') return <Database aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />;
  if (category === 'messaging') return <MessageCircle aria-hidden="true" className="size-4 text-[var(--v2-success-fg)]" />;
  if (category === 'storage') return <HardDrive aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />;
  if (category === 'observability') return <Activity aria-hidden="true" className="size-4 text-[var(--v2-warning-fg)]" />;
  if (category === 'payment') return <Settings2 aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />;
  return <Link2 aria-hidden="true" className="size-4 text-[var(--v2-text-muted)]" />;
}

export function AdminIntegrationsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminIntegrationsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<IntegrationCategory | 'all'>('all');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [lastResults, setLastResults] = useState<Record<string, IntegrationTestResult>>({});
  // Tool uji langsung berat volumetrik Blood WASM + Biteship
  const [postalDest, setPostalDest] = useState('79123');
  const [weightG, setWeightG] = useState('500');
  const [dimL, setDimL] = useState('30');
  const [dimW, setDimW] = useState('20');
  const [dimH, setDimH] = useState('10');
  const [shippingBusy, setShippingBusy] = useState(false);
  const [shippingOut, setShippingOut] = useState<{
    chargeableWeightGrams: number;
    weightEngine: string;
    unconfigured?: boolean;
    error?: string;
    pricing?: Array<{ courierName: string; serviceName: string; duration: string; price: number }>;
  } | null>(null);
  // Tool parser draft roster lokal / OCR
  const [rosterInput, setRosterInput] = useState('1. BUDI SANTOSO #10 L\nAndi 7 XL\nRaka - 99 - XXL');
  const [rosterBusy, setRosterBusy] = useState(false);
  const [rosterOut, setRosterOut] = useState<{
    reviewRequired: boolean;
    total: number;
    needsReviewCount: number;
    entries: Array<{ index: number; name: string; number: string; size: string; needsReview: boolean; reason?: string }>;
  } | null>(null);
  const [bloodDiag, setBloodDiag] = useState<{
    loaded: boolean;
    engine: string;
    bytes: number;
    exports: string[];
  } | null>(null);
  const [webhookLog, setWebhookLog] = useState<{
    total: number;
    backoffEngine: string;
    retryBackoffScheduleSec: number[];
    lastReceivedByProvider: Record<string, string>;
    events: Array<{
      provider: string;
      event_key: string;
      order_code: string;
      status_code: string;
      transaction_status: string;
      received_at: string;
    }>;
  } | null>(null);
  const [tplName, setTplName] = useState<'order_confirmation' | 'payment_received' | 'order_ready_pickup' | 'shipping_waybill'>('shipping_waybill');
  const [tplPhone, setTplPhone] = useState('081234567890');
  const [tplCustomer, setTplCustomer] = useState('Raka Pratama');
  const [tplOrder, setTplOrder] = useState('INT-011226001');
  const [tplExtra, setTplExtra] = useState('JNE · JNE123456789');
  const [tplOut, setTplOut] = useState<{ previewText: string; payload: Record<string, unknown> } | null>(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [bloodOp, setBloodOp] = useState<
    | 'thr_allowance'
    | 'impose_sheets'
    | 'rfm_total'
    | 'churn_score'
    | 'runway_tenths'
    | 'spanduk_area_total'
    | 'chargeable_weight_g'
    | 'est_prod_days'
    | 'webhook_backoff_sec'
    | 'tax_invoice'
    | 'dp_split'
    | 'pretty_price'
    | 'express_quote'
    | 'bulk_discount'
    | 'preflight_dpi'
    | 'loyalty_points'
    | 'sticker_sheets'
    | 'margin_min_price'
    | 'seasonal_cashback'
  >('thr_allowance');
  const [bloodBusy, setBloodBusy] = useState(false);
  const [bloodCalcOut, setBloodCalcOut] = useState<{ op: string; result: number; engine: string } | null>(null);

  const runBloodSample = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('Masuk sebagai admin dulu untuk menjalankan Blood WASM.', 'info');
      return;
    }
    const samples: Record<typeof bloodOp, Record<string, number | boolean | string>> = {
      thr_allowance: { tenureMonths: 6, fixedWage: 3_600_000 },
      impose_sheets: { sheetW: 325, sheetH: 485, itemW: 90, itemH: 55, qty: 100 },
      rfm_total: { days: 10, count: 12, spent: 12_000_000 },
      churn_score: { daysSinceLast: 95, avgCycleDays: 30, orderCount: 5, complaints: 1 },
      runway_tenths: { cashReserve: 30_000_000, monthlyBurn: 10_000_000, expectedRevenue: 4_000_000 },
      spanduk_area_total: { widthCm: 300, heightCm: 100, rate: 25_000 },
      chargeable_weight_g: { actualGrams: 500, lengthCm: 30, widthCm: 20, heightCm: 10 },
      est_prod_days: { queueCount: 12, dailyCapacity: 6, express: false },
      webhook_backoff_sec: { attempt: 3 },
      tax_invoice: { amount: 1_000_000, ppnRatePercent: 11, ppnIncluded: false, applyPph23: true },
      dp_split: { totalAmount: 105_000, dpPercent: 50 },
      pretty_price: { value: 12_340, step: 500 },
      express_quote: { basePrice: 100_000, tierCode: 2 },
      bulk_discount: { unitPrice: 10_000, qty: 100 },
      preflight_dpi: { pixelWidth: 3543, pixelHeight: 4724, targetWidthCm: 30, targetHeightCm: 40, usage: 'indoor_a3' },
      loyalty_points: { totalSpendRupiah: 3_030_000 },
      sticker_sheets: { itemWidthCm: 5, itemHeightCm: 5, qty: 100, gapCm: 0.3 },
      margin_min_price: { hpp: 65_000 },
      seasonal_cashback: { amount: 400_000, minOrder: 300_000, cashbackPercent: 10, maxCashback: 75_000 },
    };
    setBloodBusy(true);
    try {
      const res = await fetch('/api/integrations/blood/compute', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ op: bloodOp, args: samples[bloodOp] }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        op?: string;
        result?: number;
        engine?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || typeof json.result !== 'number') {
        showToast(json.error || 'Gagal menjalankan operasi Blood WASM.', 'error');
        return;
      }
      setBloodCalcOut({
        op: json.op || bloodOp,
        result: json.result,
        engine: json.engine || 'unknown',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghubungi server.', 'error');
    } finally {
      setBloodBusy(false);
    }
  };
  // Tool preview mapper faktur Accurate Online (read-only, sourceOfTruth: 'intorma')
  const [accOrderCode, setAccOrderCode] = useState('INT-011226001');
  const [accCustomer, setAccCustomer] = useState('Pelanggan Studio');
  const [accItem, setAccItem] = useState('Spanduk Flexi 280g');
  const [accQty, setAccQty] = useState('2');
  const [accUnitPrice, setAccUnitPrice] = useState('150000');
  const [accBusy, setAccBusy] = useState(false);
  const [accOut, setAccOut] = useState<{
    configured: boolean;
    note: string;
    payload: Record<string, unknown>;
  } | null>(null);

  const previewAccurateInvoice = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('Masuk sebagai admin dulu untuk pratinjau faktur Accurate.', 'info');
      return;
    }
    setAccBusy(true);
    try {
      const res = await fetch('/api/integrations/accurate/preview-invoice', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderCode: accOrderCode.trim(),
          customerName: accCustomer.trim(),
          transDateIso: new Date().toISOString(),
          itemName: accItem.trim(),
          quantity: Number(accQty) || 1,
          unitPrice: Number(accUnitPrice) || 0,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        note?: string;
        error?: string;
        payload?: Record<string, unknown>;
      };
      if (!res.ok || !json.ok || !json.payload) {
        showToast(json.error || 'Gagal menyusun payload faktur Accurate.', 'error');
        return;
      }
      setAccOut({
        configured: Boolean(json.configured),
        note: json.note || '',
        payload: json.payload,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghubungi server.', 'error');
    } finally {
      setAccBusy(false);
    }
  };

  const previewMetaTemplate = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('Masuk sebagai admin dulu untuk pratinjau template WA.', 'info');
      return;
    }
    setTplBusy(true);
    try {
      const [courierPart, waybillPart] = tplExtra.split('·').map((s) => s.trim());
      const params: Record<string, string> = {
        customerName: tplCustomer,
        orderCode: tplOrder,
        totalFormatted: tplExtra || 'Rp150.000',
        amountFormatted: tplExtra || 'Rp150.000',
        courier: courierPart || 'JNE',
        waybill: waybillPart || tplExtra || 'RESI001',
      };
      const res = await fetch('/api/integrations/wa/template-preview', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ template: tplName, to: tplPhone, params }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        previewText?: string;
        payload?: Record<string, unknown>;
      };
      if (!res.ok || !json.ok || !json.previewText || !json.payload) {
        showToast(json.error || 'Gagal menyusun pratinjau template.', 'error');
        return;
      }
      setTplOut({ previewText: json.previewText, payload: json.payload });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyusun pratinjau template.', 'error');
    } finally {
      setTplBusy(false);
    }
  };

  const checkShippingTool = async () => {
    setShippingBusy(true);
    setShippingOut(null);
    try {
      const res = await fetch('/api/shipping/rates', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          destinationPostalCode: postalDest,
          weightGrams: Number(weightG) || 0,
          lengthCm: Number(dimL) || 0,
          widthCm: Number(dimW) || 0,
          heightCm: Number(dimH) || 0,
        }),
      });
      const json = (await res.json()) as NonNullable<typeof shippingOut>;
      setShippingOut(json);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghitung ongkir.', 'error');
    } finally {
      setShippingBusy(false);
    }
  };

  const parseRosterTool = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('Masuk sebagai admin dulu untuk memakai parser roster.', 'info');
      return;
    }
    setRosterBusy(true);
    try {
      const res = await fetch('/api/integrations/ocr/parse-text', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: rosterInput }),
      });
      const json = (await res.json()) as NonNullable<typeof rosterOut> & { error?: string };
      if (!res.ok) {
        showToast(json.error || 'Gagal mem-parse roster.', 'error');
        return;
      }
      setRosterOut(json);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mem-parse roster.', 'error');
    } finally {
      setRosterBusy(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.adminIntegrations();
      setData(result);
      const token = getAdminToken();
      if (token) {
        void fetch('/api/admin/blood-status', {
          headers: { authorization: `Bearer ${token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d) setBloodDiag(d as NonNullable<typeof bloodDiag>);
          })
          .catch(() => undefined);
        void fetch('/api/admin/webhooks/events?limit=12', {
          headers: { authorization: `Bearer ${token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d) setWebhookLog(d as NonNullable<typeof webhookLog>);
          })
          .catch(() => undefined);
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Status integrasi tidak dapat dimuat. Pastikan sesi admin aktif.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const providers = useMemo(() => data?.providers ?? [], [data]);
  const filtered = useMemo(() => {
    if (category === 'all') return providers;
    return providers.filter((item) => item.category === category);
  }, [providers, category]);

  const summary = useMemo(() => {
    const total = providers.length;
    const connected = providers.filter((p) => p.status === 'connected').length;
    const attention = providers.filter((p) => p.status === 'degraded' || p.status === 'error').length;
    const unconfigured = providers.filter((p) => p.status === 'unconfigured').length;
    return { total, connected, attention, unconfigured };
  }, [providers]);

  const runTest = async (provider: IntegrationProviderItem) => {
    setTestingId(provider.id);
    try {
      const result = await api.adminTestIntegration(provider.id);
      setLastResults((prev) => ({ ...prev, [provider.id]: result }));
      showToast(result.message, result.ok ? 'success' : result.status === 'unconfigured' ? 'info' : 'error');
      await load();
    } catch (caught) {
      showToast(
        caught instanceof Error ? caught.message : `Gagal menguji ${provider.name}.`,
        'error',
      );
    } finally {
      setTestingId(null);
    }
  };

  const categories = Object.keys(CATEGORY_LABEL) as Array<IntegrationCategory | 'all'>;

  return (
    <AdminShell
      active="integrations"
      title="Integrasi & API"
      actions={
        <div className="flex items-center gap-2">
          <AppLink
            href="/admin/pesan"
            className="oc-btn oc-btn-neutral hidden h-9 sm:inline-flex"
          >
            <MessageCircle aria-hidden="true" className="size-3.5" />
            <span>Inbox WA</span>
          </AppLink>
          <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Muat ulang</span>
          </Button>
        </div>
      }
    >
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <div className="oc-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--v2-text-base)]">
              Pusat Integrasi &amp; Kesehatan API
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--v2-text-muted)]">
              Status diverifikasi langsung dari runtime server tanpa menampilkan nilai secret.
              Integrasi tanpa kredensial ditampilkan jujur sebagai belum diatur.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">Total</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[var(--v2-text-base)]">
                {summary.total}
              </p>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)]/60 bg-[var(--v2-success-bg)]/45 px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-success-fg)]">Terhubung</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {summary.connected}
              </p>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)]/60 bg-[var(--v2-warning-bg)]/45 px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-warning-fg)]">Perlu cek</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[var(--v2-warning-fg)]">
                {summary.attention}
              </p>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-muted)]">Belum diatur</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-[var(--v2-text-base)]">
                {summary.unconfigured}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-danger-fg)]" />
              <div className="min-w-0">
                <p className="font-medium text-[var(--v2-danger-fg)]">Gagal memuat status integrasi</p>
                <p className="mt-0.5 text-[var(--v2-text-muted)]">{error}</p>
              </div>
            </div>
            {isAdminAuthError(error) && (
              <AppLink
                href="/admin/login"
                className="oc-btn oc-btn-primary min-h-9 shrink-0 px-3 text-[12px]"
              >
                Masuk Admin
              </AppLink>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter kategori integrasi">
          {categories.map((key) => {
            const active = category === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(key)}
                className={`inline-flex min-h-9 items-center rounded-[6px] border-[0.5px] px-3 text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                    : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-base)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                {CATEGORY_LABEL[key]}
              </button>
            );
          })}
        </div>

        {loading && providers.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="h-48 animate-pulse rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((provider) => {
              const latest = lastResults[provider.id];
              const displayStatus = latest?.status ?? provider.status;
              const meta = STATUS_META[displayStatus];
              const latency = latest?.latencyMs ?? provider.latencyMs;
              const isTesting = testingId === provider.id;

              return (
                <article
                  key={provider.id}
                  className="oc-card flex flex-col justify-between p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)]">
                          <CategoryIcon category={provider.category} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-[13px] font-semibold text-[var(--v2-text-base)]">
                            {provider.name}
                          </h3>
                          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                            {CATEGORY_LABEL[provider.category]}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] font-medium ${PRIORITY_STYLE[provider.priority]}`}
                      >
                        {provider.priority === 'active' ? 'Aktif' : provider.priority}
                      </span>
                    </div>

                    <p className="mt-3 text-[12px] leading-relaxed text-[var(--v2-text-muted)]">
                      {provider.summary}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                      >
                        <span aria-hidden="true" className={`size-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                      {latency !== null && (
                        <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                          {latency} ms
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 text-[11px] leading-snug text-[var(--v2-text-faint)]">
                      {latest?.message ?? provider.detail}
                    </p>
                    {(() => {
                      const map = webhookLog?.lastReceivedByProvider;
                      const ts =
                        map?.[provider.id] ??
                        (provider.id === 'gowa' ? map?.whatsapp ?? map?.wa : undefined);
                      if (!ts) return null;
                      return (
                        <p className="mt-1.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                          Webhook terakhir: {new Date(ts).toLocaleString('id-ID')}
                        </p>
                      );
                    })()}

                    <div className="mt-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                        Kunci environment
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {provider.requiredEnv.map((envName) => {
                          const ok = provider.presentEnv.includes(envName);
                          return (
                            <span
                              key={envName}
                              className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] ${
                                ok
                                  ? 'border-[var(--v2-success-border)]/70 bg-[var(--v2-success-bg)]/40 text-[var(--v2-success-fg)]'
                                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-faint)]'
                              }`}
                            >
                              {ok && <CheckCircle2 aria-hidden="true" className="size-2.5" />}
                              <span>{envName}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void runTest(provider)}
                      disabled={isTesting}
                      className="oc-btn oc-btn-neutral min-h-9 flex-1 text-[12px]"
                    >
                      {isTesting ? (
                        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                      ) : (
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                      )}
                      <span>{isTesting ? 'Menguji…' : 'Tes Koneksi'}</span>
                    </button>
                    {provider.id === 'gowa' && (
                      <AppLink
                        href="/admin/pesan"
                        title="Buka Inbox Studio"
                        className="oc-btn oc-btn-ghost min-h-9 px-2.5"
                      >
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                      </AppLink>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {data?.security && (
          <section className="oc-card p-4">
            <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
              Keamanan Webhook &amp; Runtime
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'ADMIN_SECRET permanen', ok: Boolean(data.security.adminSecretConfigured) },
                { label: 'WA_WEBHOOK_SECRET', ok: Boolean(data.security.waWebhookSecretConfigured) },
                { label: 'CRON_SECRET', ok: Boolean(data.security.cronConfigured) },
                { label: 'VAPID Web Push', ok: Boolean(data.security.vapidConfigured) },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-[11px]"
                >
                  <span className="truncate text-[var(--v2-text-muted)]">{item.label}</span>
                  <span
                    className={`shrink-0 font-mono text-[10px] ${
                      item.ok ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
                    }`}
                  >
                    {item.ok ? 'siap' : 'kosong'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <section className="oc-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Uji Berat Volumetrik &amp; Ongkir (Biteship)
              </h3>
              <span className="oc-tag">blood-wasm</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--v2-text-muted)]">
              Menghitung berat tagih kurir Indonesia lewat Blood WASM. Tarif live aktif otomatis setelah
              <span className="font-mono"> BITESHIP_API_KEY</span> diisi.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              <label className="text-[10px] text-[var(--v2-text-faint)]">
                Kode pos
                <input value={postalDest} onChange={(e) => setPostalDest(e.target.value)} className="oc-input mt-1 font-mono" />
              </label>
              <label className="text-[10px] text-[var(--v2-text-faint)]">
                Berat (g)
                <input value={weightG} onChange={(e) => setWeightG(e.target.value)} className="oc-input mt-1 font-mono" />
              </label>
              <label className="text-[10px] text-[var(--v2-text-faint)]">
                P (cm)
                <input value={dimL} onChange={(e) => setDimL(e.target.value)} className="oc-input mt-1 font-mono" />
              </label>
              <label className="text-[10px] text-[var(--v2-text-faint)]">
                L (cm)
                <input value={dimW} onChange={(e) => setDimW(e.target.value)} className="oc-input mt-1 font-mono" />
              </label>
              <label className="text-[10px] text-[var(--v2-text-faint)]">
                T (cm)
                <input value={dimH} onChange={(e) => setDimH(e.target.value)} className="oc-input mt-1 font-mono" />
              </label>
            </div>
            <button
              type="button"
              onClick={() => void checkShippingTool()}
              disabled={shippingBusy}
              className="oc-btn oc-btn-neutral mt-3 min-h-9 w-full text-[12px]"
            >
              {shippingBusy ? 'Menghitung…' : 'Hitung Berat & Cek Tarif'}
            </button>
            {shippingOut && (
              <div className="mt-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-[11.5px]">
                <p className="font-mono text-[var(--v2-text-base)] tabular-nums">
                  Berat tagih: {shippingOut.chargeableWeightGrams?.toLocaleString('id-ID')} g · engine:{' '}
                  {shippingOut.weightEngine}
                </p>
                {shippingOut.error && (
                  <p className="mt-1 text-[var(--v2-warning-fg)]">{shippingOut.error}</p>
                )}
                {shippingOut.pricing && shippingOut.pricing.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {shippingOut.pricing.slice(0, 4).map((p, idx) => (
                      <li key={idx} className="flex justify-between gap-2 font-mono text-[11px]">
                        <span>{p.courierName} {p.serviceName} ({p.duration})</span>
                        <span>Rp{p.price.toLocaleString('id-ID')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section className="oc-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Parser Draft Roster Jersey (Pra-Cetak)
              </h3>
              <span className="oc-tag">wajib review</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--v2-text-muted)]">
              Mengubah teks daftar jersey menjadi draft terstruktur untuk diverifikasi operator sebelum masuk SPK.
            </p>
            <textarea
              rows={3}
              value={rosterInput}
              onChange={(e) => setRosterInput(e.target.value)}
              aria-label="Daftar roster pemain untuk ekstraksi"
              className="mt-3 w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-2.5 font-mono text-[11.5px] text-[var(--v2-text-base)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none"
            />
            <button
              type="button"
              onClick={() => void parseRosterTool()}
              disabled={rosterBusy}
              className="oc-btn oc-btn-neutral mt-2 min-h-9 w-full text-[12px]"
            >
              {rosterBusy ? 'Memproses…' : 'Ekstrak Draft Roster'}
            </button>
            {rosterOut && (
              <div className="mt-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-[11px]">
                <p className="font-mono text-[var(--v2-warning-fg)]">
                  Total {rosterOut.total} baris · {rosterOut.needsReviewCount} perlu cek manual (wajib review operator)
                </p>
                <ul className="mt-2 space-y-1 font-mono">
                  {rosterOut.entries.slice(0, 8).map((row) => (
                    <li key={row.index} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[var(--v2-text-base)]">
                        {row.index}. {row.name || '(kosong)'} #{row.number || '?'} · {row.size || '?'}
                      </span>
                      <span className={row.needsReview ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-success-fg)]'}>
                        {row.needsReview ? 'cek' : 'lengkap'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <section className="oc-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Pratinjau Template Resmi Meta WA
              </h3>
              <span className="oc-tag">cloud-ready</span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--v2-text-muted)]">
              Validasi parameter &amp; susun payload JSON sesuai aturan WhatsApp Cloud API resmi.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={tplName}
                onChange={(e) => setTplName(e.target.value as typeof tplName)}
                className="oc-input"
                aria-label="Pilih template WhatsApp"
              >
                <option value="order_confirmation">Konfirmasi Pesanan</option>
                <option value="payment_received">Pembayaran Diterima</option>
                <option value="order_ready_pickup">Pesanan Siap Diambil</option>
                <option value="shipping_waybill">Update Nomor Resi</option>
              </select>
              <input value={tplPhone} onChange={(e) => setTplPhone(e.target.value)} placeholder="0812..." className="oc-input font-mono" />
              <input value={tplCustomer} onChange={(e) => setTplCustomer(e.target.value)} placeholder="Nama pelanggan" className="oc-input" />
              <input value={tplOrder} onChange={(e) => setTplOrder(e.target.value)} placeholder="Kode pesanan" className="oc-input font-mono" />
            </div>
            <input
              value={tplExtra}
              onChange={(e) => setTplExtra(e.target.value)}
              placeholder="Nominal atau Kurir · Resi"
              className="oc-input mt-2 font-mono"
            />
            <button
              type="button"
              onClick={() => void previewMetaTemplate()}
              disabled={tplBusy}
              className="oc-btn oc-btn-neutral mt-2 min-h-9 w-full text-[12px]"
            >
              {tplBusy ? 'Memvalidasi…' : 'Validasi & Pratinjau Template'}
            </button>
            {tplOut && (
              <div className="mt-3 space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-[11.5px]">
                <p className="text-[var(--v2-text-base)]">{tplOut.previewText}</p>
                <pre className="oc-chat-scrollbar max-h-28 overflow-auto font-mono text-[10px] text-[var(--v2-text-faint)]">
                  {JSON.stringify(tplOut.payload, null, 2)}
                </pre>
              </div>
            )}
          </section>

          <section className="oc-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Runtime Blood Lang WebAssembly
              </h3>
              <span
                className={`oc-tag ${
                  bloodDiag?.loaded ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
                }`}
              >
                {bloodDiag?.engine ?? 'memeriksa…'}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[var(--v2-text-muted)]">
              Mesin aturan deterministik sisi server (<span className="font-mono">public/wasm/intorma_core.wasm</span>) sehingga CSP browser tetap ketat tanpa <span className="font-mono">wasm-unsafe-eval</span>.
            </p>
            {bloodDiag && bloodDiag.bytes != null ? (
              <div className="mt-3 space-y-2">
                <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]">
                  Ukuran modul: {bloodDiag.bytes.toLocaleString('id-ID')} B · {(bloodDiag.exports ?? []).length} simbol ekspor
                </p>
                <div className="flex flex-wrap gap-1">
                  {(bloodDiag.exports ?? []).map((sym) => (
                    <span
                      key={sym}
                      className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--v2-text-muted)]"
                    >
                      {sym}
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3">
                  <select
                    aria-label="Pilih operasi Blood WASM"
                    value={bloodOp}
                    onChange={(e) => setBloodOp(e.target.value as typeof bloodOp)}
                    className="oc-input min-w-0 flex-1 font-mono text-[11px]"
                  >
                    <option value="thr_allowance">thr_allowance (6 bln / Rp3.600.000)</option>
                    <option value="spanduk_area_total">spanduk_area_total (300×100 cm)</option>
                    <option value="impose_sheets">impose_sheets (100 kartu nama)</option>
                    <option value="rfm_total">rfm_total (skor pelanggan)</option>
                    <option value="churn_score">churn_score (risiko 0–100)</option>
                    <option value="runway_tenths">runway_tenths (kas / burn)</option>
                    <option value="chargeable_weight_g">chargeable_weight_g (volumetrik kurir)</option>
                    <option value="est_prod_days">est_prod_days (antrean produksi)</option>
                    <option value="webhook_backoff_sec">webhook_backoff_sec (retry #3)</option>
                    <option value="tax_invoice">tax_invoice (PPN 11% + PPh 23)</option>
                    <option value="dp_split">dp_split (DP 50% ceil Rp1.000)</option>
                    <option value="pretty_price">pretty_price (kelipatan Rp500)</option>
                    <option value="express_quote">express_quote (kilat same-day)</option>
                    <option value="bulk_discount">bulk_discount (grosir 100 pcs)</option>
                    <option value="preflight_dpi">preflight_dpi (A3+ 3543×4724 px)</option>
                    <option value="loyalty_points">loyalty_points (belanja Rp3,03 jt)</option>
                    <option value="sticker_sheets">sticker_sheets (100 stiker 5×5 cm)</option>
                    <option value="margin_min_price">margin_min_price (HPP Rp65.000)</option>
                    <option value="seasonal_cashback">seasonal_cashback (Cap Go Meh 10%)</option>
                  </select>
                  <button
                    type="button"
                    disabled={bloodBusy}
                    onClick={() => void runBloodSample()}
                    className="oc-btn oc-btn-neutral min-h-9 shrink-0 px-3 text-[11.5px]"
                  >
                    {bloodBusy ? 'Menghitung…' : 'Uji WASM'}
                  </button>
                </div>
                {bloodCalcOut && (
                  <p className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]">
                    {bloodCalcOut.op} → <strong>{bloodCalcOut.result.toLocaleString('id-ID')}</strong>{' '}
                    <span className="text-[var(--v2-success-fg)]">({bloodCalcOut.engine})</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-[11.5px] text-[var(--v2-text-faint)]">
                Masuk sebagai admin untuk memeriksa ekspor modul Blood WASM aktif.
              </p>
            )}
          </section>
        </div>

        <section className="oc-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Pratinjau Faktur Accurate Online (Read-Only)
              </h3>
              <p className="mt-0.5 text-[11.5px] text-[var(--v2-text-muted)]">
                Menyusun payload faktur standar Accurate dengan format tanggal <span className="font-mono">DD/MM/YYYY</span> (<span className="font-mono">sourceOfTruth: intorma</span>). Tidak pernah menulis ke Accurate tanpa kredensial &amp; antrean sinkronisasi resmi.
              </p>
            </div>
            <span className="oc-tag">ERP mapper</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Kode order
              <input value={accOrderCode} onChange={(e) => setAccOrderCode(e.target.value)} className="oc-input mt-1 font-mono" />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Nama pelanggan
              <input value={accCustomer} onChange={(e) => setAccCustomer(e.target.value)} className="oc-input mt-1" />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Nama item
              <input value={accItem} onChange={(e) => setAccItem(e.target.value)} className="oc-input mt-1" />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Qty
              <input inputMode="numeric" value={accQty} onChange={(e) => setAccQty(digitsOnly(e.target.value))} className="oc-input mt-1 font-mono" />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Harga satuan (Rp)
              <input
                inputMode="numeric"
                value={formatIdInput(accUnitPrice)}
                onChange={(e) => setAccUnitPrice(digitsOnly(e.target.value))}
                className="oc-input mt-1 font-mono"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={accBusy}
            onClick={() => void previewAccurateInvoice()}
            className="oc-btn oc-btn-neutral mt-3 min-h-9 w-full text-[12px] sm:w-auto sm:px-4"
          >
            {accBusy ? 'Menyusun…' : 'Susun Pratinjau Payload Faktur'}
          </button>
          {accOut && (
            <div className="mt-3 space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className={accOut.configured ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'}>
                  {accOut.note}
                </span>
                <span className="oc-tag">{accOut.configured ? 'kredensial siap' : 'preview lokal'}</span>
              </div>
              <pre className="oc-chat-scrollbar max-h-52 overflow-auto rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[#080808] p-2.5 font-mono text-[10.5px] text-[var(--v2-text-muted)]">
                {JSON.stringify(accOut.payload, null, 2)}
              </pre>
            </div>
          )}
        </section>

        <section className="oc-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--v2-text-base)]">
                Log Webhook &amp; Jadwal Exponential Backoff
              </h3>
              <p className="mt-0.5 text-[11.5px] text-[var(--v2-text-muted)]">
                Audit penerimaan webhook aktual dari tabel <span className="font-mono">webhook_events</span> (idempotency guard).
              </p>
            </div>
            {webhookLog && (
              <span className="oc-tag">
                backoff: {webhookLog.backoffEngine}
              </span>
            )}
          </div>
          {webhookLog && (
            <>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(webhookLog.retryBackoffScheduleSec ?? []).map((sec, idx) => (
                  <span
                    key={idx}
                    className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]"
                  >
                    #{idx + 1}: {sec}s
                  </span>
                ))}
              </div>
              {webhookLog.events.length === 0 ? (
                <p className="mt-3 text-[11.5px] text-[var(--v2-text-faint)]">
                  Belum ada event webhook tercatat di penyimpanan ini.
                </p>
              ) : (
                <div className="oc-chat-scrollbar mt-3 overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)]">
                  <table className="w-full min-w-[520px] text-left font-mono text-[11px]">
                    <thead className="bg-[var(--v2-bg-base)] text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                      <tr>
                        <th className="px-3 py-2">Provider</th>
                        <th className="px-3 py-2">Order</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Event Key</th>
                        <th className="px-3 py-2">Diterima</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--v2-border-muted)]">
                      {(webhookLog.events ?? []).map((ev) => (
                        <tr key={`${ev.provider}-${ev.event_key}`}>
                          <td className="px-3 py-2 text-[var(--v2-text-base)]">{ev.provider}</td>
                          <td className="px-3 py-2 text-[var(--v2-text-accent)]">{ev.order_code}</td>
                          <td className="px-3 py-2 text-[var(--v2-text-muted)]">
                            {ev.transaction_status || ev.status_code || '-'}
                          </td>
                          <td className="max-w-[180px] truncate px-3 py-2 text-[var(--v2-text-faint)]">
                            {ev.event_key}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-[var(--v2-text-faint)]">
                            {new Date(ev.received_at).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
