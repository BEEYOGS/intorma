import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { useApp } from '../../lib/router';
import {
  calculateQuote,
  getDefaultSelection,
  optionPriceLabel,
} from '../../lib/pricing';
import { formatQty, rupiah } from '../../lib/format';
import { FormField, Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ServiceCombobox } from '../../components/ui/ServiceCombobox';
import type { QuoteSelection } from '../../lib/types';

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

  const [qty, setQty] = useState<string>('10');
  const [widthCm, setWidthCm] = useState<string>('300');
  const [heightCm, setHeightCm] = useState<string>('100');
  const [selected, setSelected] = useState<QuoteSelection>({});

  useEffect(() => {
    if (!service) return;
    setSelected(getDefaultSelection(service));
    setQty(String(Math.max(1, service.min_qty)));
    if (service.pricing_model === 'area') {
      setWidthCm('300');
      setHeightCm('100');
    }
  }, [service?.id]);

  const quote = useMemo(() => {
    if (!service) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected });
  }, [service, qty, widthCm, heightCm, selected]);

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
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
            <p className="font-mono text-xs text-zinc-500">Kalkulator Biaya</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Hitung estimasi cetak &amp; desain sebelum memesan.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Pilih layanan, atur ukuran atau jumlah, lalu lihat rincian perhitungan harga secara
              langsung tanpa biaya tersembunyi.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Configuration Panel */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-5">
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

                {service.pricing_model === 'per_unit' && (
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
                        className="comfort-target flex size-10 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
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
                        className="comfort-target flex size-10 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  </FormField>
                )}

                {/* Dynamic Option Groups */}
                {service.option_groups.map((group) => {
                  const chosen = Array.isArray(selected[group.code])
                    ? (selected[group.code] as string[])
                    : [];

                  return (
                    <div key={group.code} className="space-y-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                      <div>
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {group.label}
                        </p>
                        {group.help && (
                          <p className="text-xs text-zinc-500 mt-0.5">{group.help}</p>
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
                                  ? 'border-[#0070f3] bg-[#0070f3]/8 text-zinc-950 dark:text-zinc-50'
                                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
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
                                  className="accent-[#0070f3]"
                                />
                                <span className="truncate">{opt.label}</span>
                              </div>
                              <span className="font-mono text-xs tabular-nums text-zinc-500 shrink-0">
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
            </div>

            {/* Right Sticky Quote Result */}
            <div className="lg:col-span-5">
              <div className="sticky top-24 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                  <div>
                    <p className="font-mono text-xs text-zinc-500">Estimasi Rincian</p>
                    <h2 className="mt-1 font-display text-lg font-semibold">{service.name}</h2>
                  </div>
                  <span className="font-mono text-xs text-zinc-500">± {service.days} hari</span>
                </div>

                {quote?.error ? (
                  <p role="alert" className="rounded-md border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600 dark:text-red-400">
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
                          <p className="text-zinc-900 dark:text-zinc-100">{line.label}</p>
                          {line.detail && (
                            <p className="font-mono text-xs text-zinc-500">{line.detail}</p>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100 shrink-0">
                          {rupiah(line.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
                      Total Estimasi
                    </span>
                    <span className="font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                      {quote?.price != null ? rupiah(quote.price) : '-'}
                    </span>
                  </div>
                  {service.price_note && (
                    <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                      {service.price_note}
                    </p>
                  )}
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  disabled={Boolean(quote?.error)}
                  onClick={handleProceedToOrder}
                >
                  <span>Lanjut Pesan dengan Spesifikasi Ini</span>
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
