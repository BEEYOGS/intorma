import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, MessageCircle, Minus, Plus, Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { useApp } from '../../lib/router';
import {
  calculateQuote,
  clampCountInput,
  getDefaultSelection,
  optionPriceLabel,
} from '../../lib/pricing';
import { CountOptionGroup } from '../../components/ui/CountOptionGroup';
import { BreakdownOptionGroup } from '../../components/ui/BreakdownOptionGroup';
import { formatQty, rupiah, waHref } from '../../lib/format';
import { FormField, Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ServiceCombobox } from '../../components/ui/ServiceCombobox';
import { GeistSection } from '../../components/ui/GeistGrid';
import type { QuoteSelection } from '../../lib/types';
import { AnimatedRupiah } from '../../components/ui/AnimatedRupiah';
import { AreaPreview } from '../../components/ui/AreaPreview';
import { buildQuoteShareText } from '../../lib/quote-share';
import { PiecePreview } from '../../components/ui/PiecePreview';
import { PackageCompare } from '../../components/ui/PackageCompare';
import { CompletionTimeline } from '../../components/ui/CompletionTimeline';
import { PrintMockup } from '../../components/ui/PrintMockup';
import { PrintGuideModal } from '../../components/ui/PrintGuideModal';
import { BulkTierTable } from '../../components/ui/BulkTierTable';
import { InstallmentPreview } from '../../components/ui/InstallmentPreview';

const SIZE_PRESETS: ReadonlyArray<readonly [number, number]> = [
  [100, 100],
  [200, 100],
  [300, 100],
  [300, 200],
  [400, 200],
];

export function CalculatorPage() {
  const { bootstrap, navigate } = useApp();
  const calcServices = useMemo(
    () => bootstrap.services.filter((s) => s.price_from > 0),
    [bootstrap.services],
  );

  const [serviceId, setServiceId] = useState<string>('spanduk-flexi');
  const service = useMemo(
    () => calcServices.find((s) => s.id === serviceId) ?? calcServices[0],
    [calcServices, serviceId],
  );

  // Grup 'breakdown' (mis. pcs per ukuran): total rincian menggantikan input jumlah.
  const breakdownGroup = service?.option_groups.find((g) => g.select_type === 'breakdown');
  const [qty, setQty] = useState<string>('10');
  const [widthCm, setWidthCm] = useState<string>('300');
  const [heightCm, setHeightCm] = useState<string>('100');
  const [selected, setSelected] = useState<QuoteSelection>({});
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!service) return;
    setSelected(getDefaultSelection(service));
    setQty(String(Math.max(1, service.min_qty)));
    if (service.pricing_model === 'area') {
      setWidthCm('300');
      setHeightCm('100');
    }
  }, [service?.id]);

  const widthNum = Number(widthCm);
  const heightNum = Number(heightCm);

  const quote = useMemo(() => {
    if (!service) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected });
  }, [service, qty, widthCm, heightCm, selected]);

  // Catatan ID card mengikuti orientasi aktif supaya ringkasan tidak menyebut lanskap
  // ketika pratinjau sudah potret.
  const summaryPriceNote = useMemo(() => {
    if (!service) return '';
    if (service.id !== 'id-card') return service.price_note;
    const ukuran =
      selected.orientasi === 'potret' ? 'potret 5,4 × 8,6 cm' : 'lanskap 8,6 × 5,4 cm';
    return `Harga per pcs. Ukuran ${ukuran} (CR80), bahan PVC/PET 0,76 mm, sudut membulat. Sudah termasuk finishing standar.`;
  }, [service, selected]);

  const qtyPresets = useMemo(() => {
    if (!service || service.pricing_model !== 'per_unit' || breakdownGroup) return [];
    const base = [service.min_qty, 10, 25, 50, 100, 250, 500, 1000];
    return [...new Set(base)]
      .filter((n) => n >= service.min_qty && n <= service.max_qty)
      .sort((a, b) => a - b)
      .slice(0, 6)
      .map((n) => ({
        qty: n,
        price: calculateQuote(service, { qty: n, selected }).price,
      }));
  }, [service, selected]);

  // Layanan flat: grup paket dibandingkan sebagai kartu, bukan daftar radio.
  const compareGroupCode =
    service?.pricing_model === 'flat'
      ? service.option_groups.find((g) => g.select_type === 'single')?.code
      : undefined;

  const handleShareWA = () => {
    if (!service || !quote || quote.error) return;
    const dimension =
      service.pricing_model === 'area'
        ? `Ukuran ${widthCm} × ${heightCm} cm`
        : service.pricing_model === 'per_unit'
          ? `Jumlah ${qty} ${service.unit_label || 'unit'}`
          : undefined;
    const text = buildQuoteShareText({
      serviceName: service.name,
      dimension,
      lines: quote.lines,
      total: quote.price,
      days: service.days,
    });
    window.open(waHref(bootstrap.settings.waNumber, text), '_blank', 'noopener,noreferrer');
  };

  const handleSwapSize = () => {
    setWidthCm(heightCm);
    setHeightCm(widthCm);
  };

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

  const handleProceedToOrder = () => {
    if (!service) return;
    const params = new URLSearchParams();
    params.set('layanan', service.id);
    if (service.pricing_model === 'area') {
      params.set('w', widthCm);
      params.set('h', heightCm);
    } else if (service.pricing_model === 'per_unit') {
      params.set('qty', qty);
    }
    params.set('sel', JSON.stringify(selected));
    navigate(`/order?${params.toString()}`);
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
            <p className="eyebrow">Kalkulator biaya</p>
            <h1 className="display-2 mt-3 max-w-3xl text-balance">
              Hitung estimasi cetak &amp; desain{' '}
              <span className="text-gradient-brand">sebelum memesan.</span>
            </h1>
            <p className="lede mt-4 max-w-2xl">
              Pilih layanan, atur ukuran atau jumlah, lalu lihat rincian perhitungan harga secara
              langsung tanpa biaya tersembunyi.
            </p>
          </div>
        </section>

        <section className="bg-[var(--bg-subtle)] pb-24 md:pb-0">
          <div className="shell py-8 md:py-10">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Left Configuration Panel */}
              <div className="space-y-4 lg:col-span-7">
                <div className="card space-y-5 p-5 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)]">Bingung pilih bahan?</span>
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="chip comfort-target cursor-pointer"
                    >
                      <Sparkles aria-hidden="true" className="size-3.5 text-[var(--accent-on-soft)]" />
                      <span>Panduan pilih bahan</span>
                    </button>
                  </div>
                  <FormField id="calc-service" label="Pilih Layanan">
                    <ServiceCombobox
                      id="calc-service"
                      services={calcServices}
                      value={service.id}
                      onChange={setServiceId}
                    />
                  </FormField>

                  {/* Dimensions or Quantity */}
                  {service.pricing_model === 'area' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FormField
                        id="calc-width"
                        label="Lebar (cm)"
                        hint="Contoh: 300 untuk 3 meter"
                      >
                        <Input
                          id="calc-width"
                          type="number"
                          min={1}
                          max={2000}
                          value={widthCm}
                          onChange={(e) => setWidthCm(e.target.value)}
                        />
                      </FormField>
                      <FormField
                        id="calc-height"
                        label="Tinggi (cm)"
                        hint="Contoh: 100 untuk 1 meter"
                      >
                        <Input
                          id="calc-height"
                          type="number"
                          min={1}
                          max={2000}
                          value={heightCm}
                          onChange={(e) => setHeightCm(e.target.value)}
                        />
                      </FormField>
                    </div>
                  )}
                  {service.pricing_model === 'area' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[var(--text-muted)]">Ukuran umum</span>
                        <button
                          type="button"
                          onClick={handleSwapSize}
                          aria-label="Tukar lebar dan tinggi"
                          className="comfort-target flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <ArrowLeftRight className="size-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {SIZE_PRESETS.map(([w, h]) => {
                          const active = widthCm === String(w) && heightCm === String(h);
                          return (
                            <button
                              key={w + 'x' + h}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setWidthCm(String(w));
                                setHeightCm(String(h));
                              }}
                              data-active={active}
                              className="chip comfort-target font-mono tabular-nums"
                            >
                              {w}×{h}
                            </button>
                          );
                        })}
                      </div>
                      <AreaPreview widthCm={widthNum} heightCm={heightNum} />
                    </div>
                  )}
                  {service.pricing_model === 'per_unit' && !breakdownGroup && service.price_from > 0 && (
                    <BulkTierTable
                      baseUnitPrice={service.price_from}
                      activeQty={Number(qty) || undefined}
                      unitLabel={service.unit_label || 'pcs'}
                      onSelectQty={(nextQty) => setQty(String(nextQty))}
                    />
                  )}
                  {service.pricing_model === 'per_unit' && !breakdownGroup && (
                    <FormField
                      id="calc-qty"
                      label={`Jumlah (${service.unit_label || 'unit'})`}
                      hint={`Minimal ${formatQty(service.min_qty)} ${service.unit_label}`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setQty((prev) =>
                              String(Math.max(service.min_qty, (Number(prev) || 1) - 1)),
                            )
                          }
                          aria-label="Kurangi jumlah"
                          className="comfort-target flex size-10 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Minus className="size-4" />
                        </button>
                        <Input
                          id="calc-qty"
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
                          className="comfort-target flex size-10 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                    </FormField>
                  )}

                  {service.pricing_model === 'per_unit' && !breakdownGroup && (
                    <PiecePreview
                      qty={Number(qty) || 0}
                      unit={service.unit_label || 'unit'}
                      presets={qtyPresets}
                      onPick={(n) => setQty(String(n))}
                    />
                  )}

                  {/* Dynamic Option Groups */}
                  {service.option_groups.map((group) => {
                    if (group.code === compareGroupCode) {
                      return (
                        <PackageCompare
                          key={group.code}
                          service={service}
                          group={group}
                          selected={selected}
                          onPick={handleSingleSelect}
                        />
                      );
                    }
                    if (group.select_type === 'breakdown') {
                      return (
                        <BreakdownOptionGroup
                          key={group.code}
                          service={service}
                          group={group}
                          value={selected[group.code] as string[] | undefined}
                          onChange={(values, total) => handleBreakdownChange(group.code, values, total)}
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
                        />
                      );
                    }
                    const chosen = Array.isArray(selected[group.code])
                      ? (selected[group.code] as string[])
                      : [];

                    return (
                      <div key={group.code} className="space-y-2.5 border-t border-[var(--border)] pt-5">
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            {group.label}
                          </p>
                          {group.help && (
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">{group.help}</p>
                          )}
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
                                    name={`calc-${group.code}`}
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
                </div>

                {service.requires_file && (
                  <PrintMockup
                    key={service.id}
                    service={service}
                    qty={Number(qty) || 0}
                    selected={selected}
                    size={service.pricing_model === 'area' && widthNum > 0 && heightNum > 0 ? { widthCm: widthNum, heightCm: heightNum } : undefined}
                    onOptionChange={handleSingleSelect}
                  />
                )}
              </div>

              {/* Right Sticky Quote Result */}
              <div className="lg:col-span-5">
                <div className="card sticky top-[calc(var(--header-h)+1rem)] space-y-5 p-5 md:p-6">
                  <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                    <div>
                      <p className="eyebrow">Estimasi rincian</p>
                      <h2 className="mt-1 font-display text-lg font-semibold tracking-tight">
                        {service.name}
                      </h2>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                      ± {service.days} hari
                    </span>
                  </div>

                  {quote?.error ? (
                    <p role="alert" className="rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-3 text-sm text-[var(--danger)]">
                      {quote.error}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {quote?.lines.map((line, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-4 text-sm"
                        >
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

                  <div className="border-t border-[var(--border)] pt-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        Total Estimasi
                      </span>
                      <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--accent)]">
                        <AnimatedRupiah value={quote?.price ?? null} />
                      </span>
                    </div>
                    {summaryPriceNote && (
                      <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                        {summaryPriceNote}
                      </p>
                    )}
                  </div>

                  <CompletionTimeline days={service.days} requiresFile={service.requires_file} />

                  <InstallmentPreview total={quote?.error ? null : quote?.price} />

                  <Button
                    size="lg"
                    className="w-full"
                    disabled={Boolean(quote?.error)}
                    onClick={handleProceedToOrder}
                  >
                    <span>Lanjut Pesan dengan Spesifikasi Ini</span>
                    <ArrowRight className="size-4" />
                  </Button>

                  <button
                    type="button"
                    className="btn btn-outline btn-lg w-full"
                    disabled={Boolean(quote?.error)}
                    onClick={handleShareWA}
                  >
                    <MessageCircle aria-hidden="true" className="size-4" />
                    <span>Kirim rincian ke WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Sticky Mobile Quote & CTA Bar */}
      <div
        data-testid="calc-mobile-cta-bar"
        className="no-print fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom,0px))] z-30 border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 py-2.5 backdrop-blur-xl shadow-[0_-6px_20px_rgba(0,0,0,0.08)] md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Estimasi
            </p>
            <p className="truncate font-mono text-base font-semibold tabular-nums text-[var(--accent)]">
              {quote?.error ? 'Cek input' : <AnimatedRupiah value={quote?.price ?? null} />}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleShareWA}
              disabled={Boolean(quote?.error)}
              aria-label="Kirim rincian estimasi ke WhatsApp"
              className="comfort-target inline-flex size-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-40 cursor-pointer"
            >
              <MessageCircle aria-hidden="true" className="size-4" />
            </button>
            <Button
              size="md"
              disabled={Boolean(quote?.error)}
              onClick={handleProceedToOrder}
            >
              <span>Pesan</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      <PrintGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onSelectService={(id) => {
          if (calcServices.some((s) => s.id === id)) setServiceId(id);
        }}
      />

      <Footer />
    </div>
  );
}
