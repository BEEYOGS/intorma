import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Minus, Plus, Sparkles, Tag, X } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { prependUnique, STORAGE_KEYS } from '../../lib/local-store';
import { api, getSavedCustomer, setSavedCustomer } from '../../lib/api';
import { STUDIO_BUNDLES, calculateBundleQuote } from '../../lib/bundling-engine';
import {
  calculateQuote,
  clampCountInput,
  getDefaultSelection,
  optionPriceLabel,
  parseBreakdown,
} from '../../lib/pricing';
import { CountOptionGroup } from '../../components/ui/CountOptionGroup';
import { BreakdownOptionGroup } from '../../components/ui/BreakdownOptionGroup';
import { addDaysIso } from '../../lib/calendar';
import { formatQty, normalizeWA, rupiah } from '../../lib/format';
import {
  ORDER_ERROR_TARGET,
  errorSummary,
  firstErrorField,
  hasOrderErrors,
  validateOrder,
  type OrderErrors,
} from '../../lib/order-validation';
import { FormField, Input, Textarea } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ServiceCombobox } from '../../components/ui/ServiceCombobox';
import { FileUploadZone } from '../../components/ui/FileUploadZone';
import { GeistCalendar } from '../../components/ui/GeistCalendar';
import { ContextCard } from '../../components/ui/ContextCard';
import { GeistSection } from '../../components/ui/GeistGrid';
import { PrintGuideModal } from '../../components/ui/PrintGuideModal';
import { ArtworkChecklistModal } from '../../components/ui/ArtworkChecklistModal';
import { useToast } from '../../components/ui/Toast';
import {
  clearOrderDraft,
  formatDraftAge,
  isOrderDraftMeaningful,
  loadOrderDraft,
  saveOrderDraft,
} from '../../lib/order-draft';
import type { QuoteSelection } from '../../lib/types';

const ERROR_ITEMS: { field: keyof OrderErrors; label: string; target: string }[] = [
  { field: 'name', label: 'Nama pemesan', target: 'order-name' },
  { field: 'wa', label: 'Nomor WhatsApp', target: 'order-wa' },
  { field: 'quote', label: 'Spesifikasi & ukuran', target: 'order-spec' },
  { field: 'fileLink', label: 'Tautan file', target: 'order-file-link' },
  { field: 'deadline', label: 'Jadwal target selesai', target: 'order-deadline' },
  { field: 'designAck', label: 'Konfirmasi paket desain', target: 'order-design-ack' },
];

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/** '2026-03-04' + '14:30' -> '04 Mar 2026 · 14.30'. */
export function formatOrderDeadline(dateIso: string, time: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) return 'Belum dipilih';
  const [, year, month, day] = match;
  const monthLabel = MONTHS_ID[Number(month) - 1] ?? month;
  return `${day} ${monthLabel} ${year} · ${(time || '17:00').replace(':', '.')}`;
}

export function OrderPage() {
  const { location, bootstrap, navigate } = useApp();
  const { showToast } = useToast();
  const services = bootstrap.services;

  // Draf dari sesi sebelumnya dibaca sekali saat mount. Kalau URL sudah
  // menentukan layanan lain, URL menang; draf tetap ditawarkan lewat banner.
  const [restoredDraft] = useState(() => loadOrderDraft());
  const [draftNotice, setDraftNotice] = useState<'restored' | 'saved' | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const selectedBundle = useMemo(() => {
    const paketId = queryParams.get('paket');
    if (!paketId) return null;
    const pkg = STUDIO_BUNDLES.find((b) => b.id === paketId);
    return pkg ? { pkg, quote: calculateBundleQuote(pkg) } : null;
  }, [queryParams]);
  const initialServiceId = useMemo(() => {
    const param = queryParams.get('layanan');
    if (param && services.some((s) => s.id === param)) return param;
    return services[0]?.id || 'logo';
  }, [queryParams, services]);

  const initialServiceObj = useMemo(
    () => services.find((s) => s.id === initialServiceId) ?? services[0],
    [services, initialServiceId],
  );

  const [serviceId, setServiceId] = useState(initialServiceId);
  const service = useMemo(
    () => services.find((s) => s.id === serviceId) ?? services[0],
    [services, serviceId],
  );
  // Grup 'breakdown' (mis. pcs per ukuran): total rincian menggantikan input jumlah.
  const breakdownGroup = service.option_groups.find((g) => g.select_type === 'breakdown');

  const [qty, setQty] = useState<string>(
    () => queryParams.get('qty') || String(Math.max(1, initialServiceObj?.min_qty || 1)),
  );
  const [widthCm, setWidthCm] = useState<string>(() => queryParams.get('w') || '300');
  const [heightCm, setHeightCm] = useState<string>(() => queryParams.get('h') || '100');
  const [selected, setSelected] = useState<QuoteSelection>(() => {
    const rawSel = queryParams.get('sel');
    if (rawSel) {
      try {
        return JSON.parse(rawSel) as QuoteSelection;
      } catch {}
    }
    return initialServiceObj ? getDefaultSelection(initialServiceObj) : {};
  });

  const savedCustomer = useMemo(() => getSavedCustomer(), []);
  const [name, setName] = useState(savedCustomer?.name || '');
  const [wa, setWa] = useState(savedCustomer?.wa || '');
  const [brief, setBrief] = useState(() => restoredDraft?.brief ?? '');
  const [fileLink, setFileLink] = useState(() => restoredDraft?.fileLink ?? '');
  const [fileName, setFileName] = useState(() => restoredDraft?.fileName ?? '');
  const [deadlineDate, setDeadlineDate] = useState(() => addDaysIso(initialServiceObj?.days || 3));
  const [deadlineTime, setDeadlineTime] = useState(() => restoredDraft?.deadlineTime || '17:00');
  const [designAck, setDesignAck] = useState(false);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    description: string;
    discount: number;
  } | null>(null);
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const promoPriceRef = useRef<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [errors, setErrors] = useState<OrderErrors>({});
  const [guideOpen, setGuideOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);

  // Simpan draf otomatis (debounce 900 ms) hanya setelah ada isian berarti,
  // supaya pengunjung yang sekadar melihat tidak meninggalkan data.
  useEffect(() => {
    const draft = {
      serviceId: service?.id ?? '',
      qty,
      widthCm,
      heightCm,
      selected,
      brief,
      fileLink,
      fileName,
      name,
      wa,
      deadlineDate,
      deadlineTime,
      designAck,
    };
    if (!service || !isOrderDraftMeaningful(draft)) return;
    const timer = window.setTimeout(() => {
      if (saveOrderDraft(draft)) {
        setDraftSavedAt(Date.now());
        setDraftNotice('saved');
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    service,
    qty,
    widthCm,
    heightCm,
    selected,
    brief,
    fileLink,
    fileName,
    name,
    wa,
    deadlineDate,
    deadlineTime,
    designAck,
  ]);

  // Banner draf hanya muncul bila draf memang memuat isian pengguna.
  const showRestoreBanner = useMemo(
    () => Boolean(restoredDraft && isOrderDraftMeaningful(restoredDraft)),
    [restoredDraft],
  );

  const discardDraft = () => {
    clearOrderDraft();
    setDraftNotice(null);
    setDraftSavedAt(null);
  };

  const lastAppliedSearchRef = useRef<string>(location.search);

  const handleServiceChange = (nextId: string) => {
    if (nextId === serviceId) return;
    setServiceId(nextId);
    setSubmitError('');
    const nextSvc = services.find((s) => s.id === nextId);
    if (nextSvc) {
      setSelected(getDefaultSelection(nextSvc));
      setQty(String(Math.max(1, nextSvc.min_qty)));
      if (nextSvc.pricing_model === 'area') {
        setWidthCm('300');
        setHeightCm('100');
      }
      setDeadlineDate(addDaysIso(nextSvc.days));
      setDesignAck(false);
      promoPriceRef.current = null;
      setAppliedPromo(null);
      setPromoError('');
    }
  };

  useEffect(() => {
    if (location.search === lastAppliedSearchRef.current) return;
    lastAppliedSearchRef.current = location.search;

    const params = new URLSearchParams(location.search);
    const paramSvc = params.get('layanan');
    if (paramSvc && services.some((s) => s.id === paramSvc)) {
      const target = services.find((s) => s.id === paramSvc);
      setServiceId(paramSvc);
      if (target) {
        const rawSel = params.get('sel');
        if (rawSel) {
          try {
            setSelected(JSON.parse(rawSel) as QuoteSelection);
          } catch {
            setSelected(getDefaultSelection(target));
          }
        } else {
          setSelected(getDefaultSelection(target));
        }
        setQty(params.get('qty') || String(Math.max(1, target.min_qty)));
        if (params.get('w')) setWidthCm(params.get('w')!);
        if (params.get('h')) setHeightCm(params.get('h')!);
        setDeadlineDate(addDaysIso(target.days));
      }
    }
  }, [location.search, services]);

  const quote = useMemo(() => {
    if (!service || service.price_from <= 0) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected });
  }, [service, qty, widthCm, heightCm, selected]);

  // Harga bisa berubah setelah promo dipakai (ganti paket, ukuran, jumlah).
  // Validasi ulang terhadap total terbaru, dan buang promo kalau ternyata tidak
  // lagi memenuhi syarat — jangan sampai diskon lama menempel di total baru.
  useEffect(() => {
    if (!appliedPromo) return;
    if (quote?.price == null) {
      setAppliedPromo(null);
      setPromoError('Kode promo dilepas karena layanan ini belum punya harga otomatis.');
      return;
    }
    if (promoPriceRef.current === quote.price) return;

    let cancelled = false;
    const price = quote.price;
    api
      .validatePromo(appliedPromo.code, price)
      .then((res) => {
        if (cancelled) return;
        promoPriceRef.current = price;
        setAppliedPromo({
          code: res.promo.code,
          description: res.promo.description,
          discount: res.discount,
        });
        setPromoError('');
      })
      .catch((err) => {
        if (cancelled) return;
        promoPriceRef.current = null;
        setAppliedPromo(null);
        setPromoError(
          err instanceof Error ? err.message : 'Kode promo tidak lagi berlaku untuk total ini.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [quote?.price, appliedPromo]);

  // Total unit pesanan: rincian ukuran (breakdown) menang atas input jumlah.
  const orderQty = useMemo(() => {
    if (breakdownGroup) {
      const parsed = parseBreakdown(breakdownGroup, selected[breakdownGroup.code] as string[] | undefined);
      if (typeof parsed === 'string') return 0;
      return Object.values(parsed).reduce((sum, n) => sum + n, 0);
    }
    return Number(qty) || 0;
  }, [breakdownGroup, selected, qty]);

  const deadlineIso = useMemo(() => {
    if (!deadlineDate) return '';
    const parsed = new Date(`${deadlineDate}T${deadlineTime || '17:00'}:00+07:00`);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }, [deadlineDate, deadlineTime]);

  // Setelah percobaan kirim pertama, validasi ulang otomatis sehingga galat
  // hilang begitu isian diperbaiki (tanpa menunggu klik "Kirim Pesanan" lagi).
  const [submitAttempted, setSubmitAttempted] = useState(false);
  useEffect(() => {
    if (!submitAttempted || !service) return;
    setErrors(
      validateOrder({
        name,
        wa,
        fileLink,
        deadlineIso,
        quoteError: quote?.error,
        service,
        designAck,
      }),
    );
  }, [submitAttempted, name, wa, fileLink, deadlineIso, quote?.error, service, designAck]);

  const errorCount = Object.keys(errors).length;

  const clearError = (field: keyof OrderErrors) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSubmitError('');
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    if (!quote?.price) {
      setPromoError('Pilih layanan dengan harga otomatis untuk memakai kode promo.');
      return;
    }
    setPromoLoading(true);
    setPromoError('');
    try {
      const res = await api.validatePromo(promoInput.trim(), quote.price);
      promoPriceRef.current = quote.price;
      setAppliedPromo({
        code: res.promo.code,
        description: res.promo.description,
        discount: res.discount,
      });
      showToast(`Kode promo ${res.promo.code} diterapkan.`, 'success');
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'Kode promo tidak valid.');
    } finally {
      setPromoLoading(false);
    }
  };

  const finalTotal = useMemo(() => {
    if (quote?.price == null) return null;
    return Math.max(0, quote.price - (appliedPromo?.discount ?? 0));
  }, [quote?.price, appliedPromo]);

  const handleSingleSelect = (groupCode: string, optCode: string) => {
    setSelected((prev) => ({ ...prev, [groupCode]: [optCode] }));
  };

  const handleMultiToggle = (groupCode: string, optCode: string) => {
    setSelected((prev) => {
      const current = Array.isArray(prev[groupCode]) ? (prev[groupCode] as string[]) : [];
      const exists = current.includes(optCode);
      return {
        ...prev,
        [groupCode]: exists ? current.filter((c) => c !== optCode) : [...current, optCode],
      };
    });
  };

  const handleCountChange = (groupCode: string, value: string) => {
    setSelected((prev) => ({ ...prev, [groupCode]: [clampCountInput(value)] }));
  };

  const handleBreakdownChange = (groupCode: string, values: string[], total: number) => {
    setSelected((prev) => ({ ...prev, [groupCode]: values }));
    setQty(String(total));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) return;
    setSubmitError('');

    const formErrors = validateOrder({
      name,
      wa,
      fileLink,
      deadlineIso,
      quoteError: quote?.error,
      service,
      designAck,
    });
    setErrors(formErrors);
    setSubmitAttempted(true);
    if (hasOrderErrors(formErrors)) {
      setSubmitError(errorSummary(formErrors));
      const target = firstErrorField(formErrors);
      const element = target ? document.getElementById(ORDER_ERROR_TARGET[target]) : null;
      element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      element?.focus({ preventScroll: true });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createOrder({
        serviceId: service.id,
        name: name.trim(),
        wa: wa.trim(),
        brief: brief.trim(),
        fileLink: fileLink.trim(),
        fileName,
        qty,
        widthCm,
        heightCm,
        selected,
        promoCode: appliedPromo?.code || '',
        deadlineAt: deadlineIso || null,
        designAck,
      });

      // Pesanan sudah tercatat di server: draf lokal tidak diperlukan lagi.
      clearOrderDraft();
      setDraftNotice(null);

      // Jalur yang sama dengan pembacaan di TrackPage: isi yang rusak dibaca
      // sebagai daftar kosong lalu diperbaiki, bukan melempar ke `catch {}`
      // yang dulu membuat kode pesanan tidak tersimpan tanpa tanda apa pun.
      prependUnique(STORAGE_KEYS.recentOrders, res.order.code, { limit: 6 });

      const savedIdentity = { name: res.order.name, wa: normalizeWA(res.order.wa) };
 setSavedCustomer(savedIdentity);
 showToast(`Pesanan ${res.order.code} berhasil dibuat.`, 'success');
      navigate(`/lacak/${res.order.code}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!service) return null;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--border)]">
          <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="surface-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="shell relative py-10 md:py-14">
            <p className="eyebrow">Buat pesanan</p>
            <h1 className="display-2 mt-3 max-w-3xl text-balance">
              Atur spesifikasi &amp; <span className="text-gradient-brand">kirim pesanan.</span>
            </h1>
            <p className="lede mt-4 max-w-xl">
              Sesuaikan bahan, ukuran, dan jumlah. Total tagihan dihitung otomatis sebelum kamu
              mengirim pesanan.
            </p>
          </div>
        </section>

        <section className="bg-[var(--bg-subtle)] pb-24 md:pb-0">
          <form id="order-form" onSubmit={handleSubmit} className="shell py-8 md:py-10" noValidate>
            {showRestoreBanner && draftNotice !== null && (
              <div
                role="status"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] px-4 py-3"
              >
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-medium text-[var(--text-primary)]">Draf dipulihkan.</span>{' '}
                  Isian dari kunjungan sebelumnya ({restoredDraft ? formatDraftAge(restoredDraft.savedAt) : ''})
                  sudah dimuat kembali di perangkat ini.
                </p>
                <button
                  type="button"
                  onClick={discardDraft}
                  className="link-underline shrink-0 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Hapus draf
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Left Form Column */}
              <div className="lg:col-span-7 space-y-6">
                {selectedBundle && (
                  <div className="relative overflow-hidden rounded-lg border border-[var(--accent)]/60 bg-[var(--surface)] p-5 text-[var(--text-primary)]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent"
                    />
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                          Paket dipilih · Hemat {selectedBundle.quote.savingsPercent}%
                        </p>
                        <h3 className="mt-1 font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                          {selectedBundle.pkg.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{selectedBundle.pkg.tagline}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] line-through">
                          {rupiah(selectedBundle.quote.normalTotal)}
                        </p>
                        <p className="font-display text-xl font-bold tabular-nums text-[var(--accent)]">
                          {rupiah(selectedBundle.quote.bundleTotal)}
                        </p>
                      </div>
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                      {selectedBundle.pkg.items.map((item) => (
                        <li
                          key={item.label}
                          className="rounded-md border border-[var(--border)] bg-[var(--v2-bg-button-neutral)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
                        >
                          {item.label}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>Hemat <strong className="text-[var(--text-primary)]">{rupiah(selectedBundle.quote.discountAmount)}</strong> dibanding pesan satuan.</span>
                      <AppLink
                        href={'/order?layanan=' + encodeURIComponent(serviceId)}
                        className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Lepas paket
                      </AppLink>
                    </div>
                  </div>
                )}

                {/* Step 1: Service & Specs */}
                <section id="order-spec" tabIndex={-1} className="card space-y-5 rounded-lg p-5 md:p-6 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/25">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                    <h2 className="font-display text-base font-semibold">
                      01. Layanan &amp; Spesifikasi
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setGuideOpen(true)}
                        className="chip comfort-target h-8 px-2.5 text-[11px] cursor-pointer"
                      >
                        <Sparkles aria-hidden="true" className="size-3 text-[var(--accent-on-soft)]" />
                        <span>Panduan bahan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setChecklistOpen(true)}
                        className="chip comfort-target h-8 px-2.5 text-[11px] cursor-pointer"
                      >
                        <CheckCircle2 aria-hidden="true" className="size-3 text-[var(--success)]" />
                        <span>Cek file</span>
                      </button>
                      <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                        ± {service.days} hari
                      </span>
                    </div>
                  </div>

                  <FormField id="order-service" label="Pilih Layanan" required>
                    <ServiceCombobox
                      id="order-service"
                      services={services}
                      value={service.id}
                      onChange={handleServiceChange}
                    />
                  </FormField>

                  {/* Dimensions / Quantity */}
                  {service.pricing_model === 'area' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FormField id="order-width" label="Lebar (cm)" required>
                        <Input
                          id="order-width"
                          type="number"
                          min={1}
                          max={2000}
                          value={widthCm}
                          onChange={(e) => setWidthCm(e.target.value)}
                        />
                      </FormField>
                      <FormField id="order-height" label="Tinggi (cm)" required>
                        <Input
                          id="order-height"
                          type="number"
                          min={1}
                          max={2000}
                          value={heightCm}
                          onChange={(e) => setHeightCm(e.target.value)}
                        />
                      </FormField>
                    </div>
                  )}

                  {service.pricing_model === 'per_unit' && !breakdownGroup && (
                    <FormField
                      id="order-qty"
                      label={`Jumlah (${service.unit_label || 'unit'})`}
                      hint={`Minimal ${formatQty(service.min_qty)} ${service.unit_label}`}
                      required
                    >
                      <div className="flex items-center gap-2 max-w-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setQty((prev) =>
                              String(Math.max(service.min_qty, (Number(prev) || 1) - 1)),
                            )
                          }
                          aria-label="Kurangi jumlah"
                          className="comfort-target flex size-10 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Minus className="size-4" />
                        </button>
                        <Input
                          id="order-qty"
                          type="number"
                          min={service.min_qty}
                          max={service.max_qty}
                          value={qty}
                          onChange={(e) => setQty(e.target.value)}
                          className="font-mono text-center"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQty((prev) =>
                              String(Math.min(service.max_qty, (Number(prev) || 0) + 1)),
                            )
                          }
                          aria-label="Tambah jumlah"
                          className="comfort-target flex size-10 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                    </FormField>
                  )}

                  {/* Options */}
                  {service.option_groups.map((group) => {
                    if (group.select_type === 'breakdown') {
                      return (
                        <BreakdownOptionGroup
                          key={group.code}
                          service={service}
                          group={group}
                          value={selected[group.code] as string[] | undefined}
                          onChange={(values, total) => handleBreakdownChange(group.code, values, total)}
                          className="space-y-2.5 pt-2"
                        />
                      );
                    }
                    if (group.select_type === 'count') {
                      return (
                        <CountOptionGroup
                          key={group.code}
                          service={service}
                          group={group}
                          value={selected[group.code]?.[0]}
                          onChange={(v) => handleCountChange(group.code, v)}
                          className="space-y-2.5 pt-2"
                        />
                      );
                    }
                    const chosen = Array.isArray(selected[group.code])
                      ? (selected[group.code] as string[])
                      : [];
                    return (
                      <div key={group.code} className="space-y-2.5 pt-2">
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {group.label}
                          </p>
                          {group.help && <p className="text-xs text-[var(--text-muted)]">{group.help}</p>}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {group.options.map((opt) => {
                            const isChecked = chosen.includes(opt.code);
                            return (
                              <label
                                key={opt.code}
                                className={`comfort-target flex items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                                  isChecked
                                    ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)]/8 text-[var(--text-primary)]'
                                    : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type={group.select_type === 'single' ? 'radio' : 'checkbox'}
                                    name={`order-${group.code}`}
                                    checked={isChecked}
                                    onChange={() =>
                                      group.select_type === 'single'
                                        ? handleSingleSelect(group.code, opt.code)
                                        : handleMultiToggle(group.code, opt.code)
                                    }
                                    className="shrink-0 accent-[var(--accent)]"
                                  />
                                  <span className="leading-snug">{opt.label}</span>
                                </div>
                                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                                  {optionPriceLabel(service, opt)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {service.category === 'design' && (
                    <div className="rounded-md border border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/5 p-4">
                      <label className="flex items-start gap-3 text-sm cursor-pointer">
                        <input
                          id="order-design-ack"
                          type="checkbox"
                          aria-label="Saya memahami cakupan paket desain, kuota revisi, dan estimasi pengerjaan"
                          checked={designAck}
                          aria-invalid={errors.designAck ? true : undefined}
                          aria-describedby={errors.designAck ? 'order-design-ack-error' : undefined}
                          onChange={(e) => {
                            setDesignAck(e.target.checked);
                            clearError('designAck');
                          }}
                          className="mt-1 size-4 accent-[var(--accent)]"
                        />
                        <span className="text-[var(--text-secondary)] leading-relaxed">
                          Saya memahami cakupan paket desain, kuota revisi, dan estimasi pengerjaan (
                          {service.price_note})
                        </span>
                      </label>
                      {errors.designAck && (
                        <p id="order-design-ack-error" role="alert" className="mt-2 text-xs text-[var(--danger-fg)]">
                          {errors.designAck}
                        </p>
                      )}
                    </div>
                  )}
                </section>

                {/* Step 2: File Drag & Drop + Brief */}
                <section className="card space-y-5 p-5 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                    <h2 className="font-display text-base font-semibold">
                      02. Unggah File &amp; Brief Proyek
                    </h2>
                    <ContextCard
                      triggerLabel="Tips Link Google Drive"
                      align="end"
                      eyebrow="Akses File Desain"
                      title="Pastikan izin folder Drive terbuka"
                      description="Jika memakai tautan Google Drive, atur akses berbagi ke 'Siapa saja yang memiliki link (Viewer)' agar tim cetak langsung bisa mengunduh file resolusi asli."
                      meta={[
                        { label: 'Format cetak', value: 'PDF / AI / CDR / TIFF' },
                        { label: 'Resolusi min.', value: '300 DPI (CMYK)' },
                      ]}
                    />
                  </div>

                  <FileUploadZone
                    fileName={fileName}
                    onFileNameChange={setFileName}
                    fileLink={fileLink}
                    onFileLinkChange={setFileLink}
                    requiresFile={service.requires_file}
                    customerWa={wa}
                    widthCm={widthCm}
                    heightCm={heightCm}
                    category={service.category}
                    serviceId={service.id}
                  />

                  <FormField
                    id="order-brief"
                    label="Catatan / Brief Proyek"
                    hint="Jelaskan teks, warna, ukuran khusus, atau instruksi finishing yang dibutuhkan."
                  >
                    <Textarea
                      id="order-brief"
                      value={brief}
                      onChange={(e) => setBrief(e.target.value)}
                      placeholder="Contoh: Warna latar hitam doff, teks utama putih, sertakan QR website di pojok kanan bawah..."
                    />
                  </FormField>
                </section>

                {/* Step 3: Contact & Deadline */}
                <section className="card space-y-5 p-5 md:p-6">
                  <h2 className="border-b border-[var(--border)] pb-3 font-display text-base font-semibold">
                    03. Kontak &amp; Jadwal Selesai
                  </h2>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField id="order-name" label="Nama Pemesan" required error={errors.name}>
                      <Input
                        id="order-name"
                        value={name}
                        hasError={Boolean(errors.name)}
                        aria-invalid={errors.name ? true : undefined}
                        aria-describedby={errors.name ? 'order-name-error' : undefined}
                        autoComplete="name"
                        onChange={(e) => {
                          setName(e.target.value);
                          clearError('name');
                        }}
                        placeholder="Nama lengkap atau nama usaha"
                      />
                    </FormField>
                    <FormField
                      id="order-wa"
                      label="Nomor WhatsApp"
                      hint="Untuk notifikasi progres dan pengiriman file."
                      required
                    >
                      <Input
                        id="order-wa"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={wa}
                        hasError={Boolean(errors.wa)}
                        aria-invalid={errors.wa ? true : undefined}
                        aria-describedby={errors.wa ? 'order-wa-error' : undefined}
                        onChange={(e) => {
                          setWa(e.target.value);
                          clearError('wa');
                        }}
                        placeholder="081234567890"
                      />
                    </FormField>
                  </div>

                  <div className="space-y-2 pt-1">
                    <p id="order-deadline-label" className="block text-sm font-medium text-[var(--text-primary)]">
                      Jadwal Target Selesai
                    </p>
                    <div
                      id="order-deadline"
                      tabIndex={-1}
                      aria-labelledby="order-deadline-label"
                      aria-describedby={errors.deadline ? 'order-deadline-error' : undefined}
                      className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]/30"
                    >
                    <GeistCalendar
                      value={deadlineDate}
                      onChange={setDeadlineDate}
                      timeValue={deadlineTime}
                      onTimeChange={setDeadlineTime}
                      minDate={addDaysIso(0)}
                      recommendedDays={service.days}
                    />
                    </div>
                    {errors.deadline && (
                      <p id="order-deadline-error" role="alert" className="text-xs text-[var(--danger-fg)]">
                        {errors.deadline}
                      </p>
                    )}
                  </div>
                </section>
              </div>

              {/* Right Sticky Summary Column */}
              <div className="lg:col-span-5">
                <div className="card sticky top-[calc(var(--header-h)+1rem)] space-y-5 p-5 md:p-6">
                  <div className="border-b border-[var(--border)] pb-4">
                    <p className="eyebrow">Ringkasan pesanan</p>
                    <h2 className="mt-1 font-display text-lg font-semibold tracking-tight">
                      {service.name}
                    </h2>
                  </div>

                  {/* Fakta pesanan tetap terlihat walau harga belum dihitung, supaya
                      pengguna bisa memeriksa spesifikasi sebelum mengirim. */}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[11px]">
                    <div>
                      <dt className="text-[var(--text-muted)]">Jumlah</dt>
                      <dd className="mt-0.5 text-sm tabular-nums text-[var(--text-primary)]">
                        {formatQty(orderQty)}{' '}
                        <span className="text-[var(--text-muted)]">{service.unit_label || 'unit'}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Pengerjaan</dt>
                      <dd className="mt-0.5 text-sm tabular-nums text-[var(--text-primary)]">
                        ± {service.days} hari
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[var(--text-muted)]">Target selesai</dt>
                      <dd className="mt-0.5 text-sm tabular-nums text-[var(--text-primary)]">
                        {deadlineDate ? formatOrderDeadline(deadlineDate, deadlineTime) : 'Belum dipilih'}
                      </dd>
                    </div>
                  </dl>

                  {service.price_from <= 0 ? (
                    <p className="border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                      Layanan ini menggunakan penawaran khusus berdasarkan brief. Total akhir akan
                      dikonfirmasi admin sebelum pembayaran dilakukan.
                    </p>
                  ) : quote?.error ? (
                    <p role="alert" className="text-sm text-[var(--danger-fg)]">
                      {quote.error}
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-sm">
                      {quote?.lines.map((line, i) => (
                        <div key={i} className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[var(--text-primary)]">{line.label}</p>
                            {line.detail && (
                              <p className="font-mono text-xs text-[var(--text-muted)]">{line.detail}</p>
                            )}
                          </div>
                          <span className="font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                            {rupiah(line.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Promo Code Input */}
                  {service.price_from > 0 && (
                    <div className="border-t border-[var(--border)] pt-4 space-y-2">
                      <label htmlFor="order-promo" className="block text-xs font-medium text-[var(--text-secondary)]">
                        Kode Promo (opsional, mis. HEMAT10)
                      </label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Tag className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--text-muted)]" />
                          <input
                            id="order-promo"
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                            placeholder="Masukkan kode"
                            className="comfort-target w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 py-2 text-xs font-mono uppercase text-[var(--text-primary)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                          />
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={promoLoading}
                          onClick={handleApplyPromo}
                        >
                          Pakai
                        </Button>
                      </div>
                      {promoError && (
                        <p role="alert" className="text-xs text-[var(--danger-fg)]">
                          {promoError}
                        </p>
                      )}
                      {appliedPromo && (
                        <div className="flex items-center justify-between rounded-md border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--text-primary)]">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="size-3.5 shrink-0 text-[var(--accent)]" />
                            <span>
                              <strong>{appliedPromo.code}</strong> (−{rupiah(appliedPromo.discount)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              promoPriceRef.current = null;
                              setAppliedPromo(null);
                              setPromoError('');
                            }}
                            aria-label="Hapus promo"
                            className="p-0.5 hover:opacity-75 cursor-pointer"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Totals */}
                  <div className="border-t border-[var(--border)] pt-4 space-y-2">
                    {appliedPromo && quote?.price != null && (
                      <div className="flex justify-between text-xs text-[var(--text-muted)]">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums">{rupiah(quote.price)}</span>
                      </div>
                    )}
                    {appliedPromo && (
                      <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                        <span>Diskon ({appliedPromo.code})</span>
                        <span className="font-mono tabular-nums">
                          −{rupiah(appliedPromo.discount)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Total Tagihan
                      </span>
                      <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--accent)]">
                        {finalTotal != null ? rupiah(finalTotal) : 'Sesuai brief'}
                      </span>
                    </div>
                  </div>

                  {(errorCount > 0 || submitError) && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      className="rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-3 text-xs text-[var(--danger-fg)]"
                    >
                      {errorCount > 0 ? (
                        <>
                          <p className="font-medium">
                            {errorCount} isian belum selesai
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {ERROR_ITEMS.filter((item) => errors[item.field]).map((item) => (
                              <li key={item.field}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const el = document.getElementById(item.target);
                                    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                                    el?.focus({ preventScroll: true });
                                  }}
                                  className="text-left underline decoration-current/40 underline-offset-2 hover:decoration-current cursor-pointer"
                                >
                                  {item.label}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        submitError
                      )}
                    </div>
                  )}

                  {draftSavedAt !== null && (
                    <p
                      aria-live="polite"
                      className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]"
                    >
                      <Check aria-hidden="true" className="size-3 text-[var(--success)]" />
                      Draf tersimpan di perangkat · {formatDraftAge(draftSavedAt)}
                    </p>
                  )}

                  <Button type="submit" size="lg" loading={submitting} className="w-full">
                    <span>Kirim Pesanan</span>
                    <ArrowRight className="size-4" />
                  </Button>

                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Setelah dikirim, kamu langsung mendapatkan kode pelacakan dan instruksi transfer
                    bank.
                  </p>
                </div>
              </div>
            </div>
          </form>
        </section>
      </main>

      {/* Sticky Mobile Total & Submit Bar */}
      <div
        data-testid="order-mobile-cta-bar"
        className="no-print fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom,0px))] z-30 border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 py-2.5 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Total Tagihan
            </p>
            <p className="truncate font-mono text-base font-semibold tabular-nums text-[var(--accent)]">
              {finalTotal != null ? rupiah(finalTotal) : 'Sesuai brief'}
            </p>
          </div>
          <Button type="submit" form="order-form" size="md" loading={submitting}>
            <span>Kirim Pesanan</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <PrintGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onSelectService={(id) => {
          if (services.some((s) => s.id === id)) handleServiceChange(id);
        }}
      />
      <ArtworkChecklistModal open={checklistOpen} onClose={() => setChecklistOpen(false)} />

      <Footer />
    </div>
  );
}