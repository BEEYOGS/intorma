import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, X } from '../ui/d2-icons';
import { api } from '../../lib/api';
import { rupiah } from '../../lib/format';
import { calculateQuote, encodeBreakdown, getDefaultSelection, priceLabel } from '../../lib/pricing';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import type { QuoteResponse, Service, ServiceOptionGroup } from '../../lib/types';

interface PriceSimulatorProps {
  services: Service[];
  initialServiceId?: string;
  onClose: () => void;
}

export function PriceSimulator({ services, initialServiceId, onClose }: PriceSimulatorProps) {
  const [serviceId, setServiceId] = useState(initialServiceId ?? services[0]?.id ?? '');
  const service = services.find((candidate) => candidate.id === serviceId) ?? null;
  const [qty, setQty] = useState('1');
  const [widthCm, setWidthCm] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [selection, setSelection] = useState<Record<string, string[]>>({});
  const [promo, setPromo] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<QuoteResponse | null>(null);

  useEffect(() => {
    if (!service) return;
    setSelection(getDefaultSelection(service));
    setQty(service.pricing_model === 'area' ? '' : String(Math.max(1, Number(service.min_qty) || 1)));
    setWidthCm('');
    setHeightCm('');
    setPromo('');
    setResult(null);
    setError('');
  }, [serviceId]);

  const localQuote = useMemo(() => {
    if (!service) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected: selection });
  }, [service, qty, widthCm, heightCm, selection]);

  const runSimulation = async () => {
    if (!service) return;
    setPending(true);
    setError('');
    try {
      const response = await api.quote({
        serviceId: service.id,
        qty,
        widthCm,
        heightCm,
        selected: selection,
        promoCode: promo.trim() || undefined,
        includeInactive: true,
      });
      setResult(response.quote);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Simulasi gagal dijalankan.');
    } finally {
      setPending(false);
    }
  };

  const setGroupValue = (group: ServiceOptionGroup, value: string) => {
    setSelection((prev) => ({ ...prev, [group.code]: value ? [value] : [] }));
  };

  const toggleMulti = (group: ServiceOptionGroup, code: string) => {
    setSelection((prev) => {
      const current = prev[group.code] ?? [];
      const next = current.includes(code) ? current.filter((item) => item !== code) : [...current, code];
      return { ...prev, [group.code]: next };
    });
  };

  const setBreakdownCount = (group: ServiceOptionGroup, code: string, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    setSelection((prev) => {
      const counts: Record<string, number> = {};
      for (const entry of prev[group.code] ?? []) {
        const [key, value] = entry.split(':');
        counts[key] = Number(value) || 0;
      }
      counts[code] = digits ? Number(digits) : 0;
      return { ...prev, [group.code]: encodeBreakdown(counts) };
    });
  };

  const breakdownCount = (group: ServiceOptionGroup, code: string) => {
    for (const entry of selection[group.code] ?? []) {
      const [key, value] = entry.split(':');
      if (key === code) return value;
    }
    return '0';
  };

  const activeOptions = (group: ServiceOptionGroup) => group.options.filter((option) => option.active !== false);
  const priceMismatch =
    Boolean(result && localQuote && localQuote.price != null && localQuote.price !== result.price);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="price-simulator-title"
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="w-full max-w-3xl rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg)] dark:bg-[#0a0a0d] shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 id="price-simulator-title" className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Calculator aria-hidden="true" className="size-4" />
              Simulator Harga
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Harga dihitung server — angka yang dilihat pelanggan di katalog dan kalkulator.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Tutup simulator">
            <X aria-hidden="true" className="size-4" />
          </Button>
        </header>

        <div className="space-y-5 px-5 py-4">
          <FormField id="sim-service" label="Layanan">
            <Select id="sim-service" value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
              {services.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.active ? '' : ' (nonaktif)'}
                </option>
              ))}
            </Select>
          </FormField>

          {service && (
            <div className="grid gap-3 sm:grid-cols-3">
              {service.pricing_model === 'area' ? (
                <>
                  <FormField id="sim-width" label="Lebar (cm)" hint="Mis. 300">
                    <Input
                      id="sim-width"
                      inputMode="numeric"
                      value={widthCm}
                      onChange={(event) => setWidthCm(event.target.value.replace(/\D/g, ''))}
                      className="font-mono"
                    />
                  </FormField>
                  <FormField id="sim-height" label="Tinggi (cm)" hint="Mis. 200">
                    <Input
                      id="sim-height"
                      inputMode="numeric"
                      value={heightCm}
                      onChange={(event) => setHeightCm(event.target.value.replace(/\D/g, ''))}
                      className="font-mono"
                    />
                  </FormField>
                  <div className="flex flex-wrap items-end gap-1.5">
                    {[['100', '100'], ['200', '100'], ['300', '200']].map(([w, h]) => (
                      <Button
                        key={`${w}x${h}`}
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setWidthCm(w);
                          setHeightCm(h);
                        }}
                      >
                        {Number(w) / 100}×{Number(h) / 100} m
                      </Button>
                    ))}
                  </div>
                </>
              ) : (
                <FormField
                  id="sim-qty"
                  label={`Jumlah (${service.unit_label || 'unit'})`}
                  hint={`Min ${service.min_qty} · maks ${service.max_qty}`}
                >
                  <div className="space-y-1.5">
                    <Input
                      id="sim-qty"
                      inputMode="numeric"
                      value={qty}
                      onChange={(event) => setQty(event.target.value.replace(/\D/g, ''))}
                      className="font-mono"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['1', '2', '10', '100'].map((preset) => (
                        <Button key={preset} variant="secondary" size="sm" onClick={() => setQty(preset)}>
                          {preset}
                        </Button>
                      ))}
                    </div>
                  </div>
                </FormField>
              )}
              <FormField id="sim-promo" label="Kode promo (opsional)">
                <Input
                  id="sim-promo"
                  value={promo}
                  onChange={(event) => setPromo(event.target.value.toUpperCase())}
                  placeholder="Mis. HEMAT10"
                  className="font-mono uppercase"
                />
              </FormField>
            </div>
          )}

          {service && service.option_groups.length > 0 && (
            <div className="space-y-4 rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-transparent dark:bg-[#050506] p-4">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Opsi terpilih</p>
              {service.option_groups.map((group) => (
                <div key={group.code} className="space-y-2">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {group.label}
                    {group.required && <span className="ml-1 text-[var(--danger)]">*</span>}
                  </p>
                  {group.select_type === 'single' && (
                    <Select
                      id={`sim-group-${group.code}`}
                      aria-label={group.label}
                      value={selection[group.code]?.[0] ?? ''}
                      onChange={(event) => setGroupValue(group, event.target.value)}
                    >
                      <option value="">— Tanpa opsi —</option>
                      {activeOptions(group).map((option) => (
                        <option key={option.code} value={option.code}>
                          {option.label}
                          {option.price_delta ? ` (+${rupiah(option.price_delta)})` : ''}
                        </option>
                      ))}
                    </Select>
                  )}
                  {group.select_type === 'multi' && (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {activeOptions(group).map((option) => (
                        <label key={option.code} className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={(selection[group.code] ?? []).includes(option.code)}
                            onChange={() => toggleMulti(group, option.code)}
                          />
                          <span>
                            {option.label}
                            {option.price_delta ? ` (+${rupiah(option.price_delta)})` : ''}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  {group.select_type === 'count' && (
                    <Input
                      inputMode="numeric"
                      value={selection[group.code]?.[0] ?? '0'}
                      onChange={(event) => setGroupValue(group, event.target.value.replace(/\D/g, ''))}
                      className="max-w-32 font-mono"
                      aria-label={`Jumlah ${group.label}`}
                    />
                  )}
                  {group.select_type === 'breakdown' && (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {activeOptions(group).map((option) => (
                        <label key={option.code} className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                          <span>{option.label}</span>
                          <Input
                            inputMode="numeric"
                            value={breakdownCount(group, option.code)}
                            onChange={(event) => setBreakdownCount(group, option.code, event.target.value)}
                            className="max-w-20 font-mono"
                            aria-label={`Jumlah ${option.label}`}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">
              {service ? priceLabel(service) : 'Pilih layanan untuk mulai.'}
            </p>
            <Button onClick={runSimulation} loading={pending} disabled={!service}>
              Hitung harga di server
            </Button>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/5 px-3 py-2 text-xs text-[var(--danger)]">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          )}

          {result && (
            <div className="space-y-3 rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-transparent dark:bg-[#050506] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Rincian dari server</p>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    priceMismatch
                      ? 'bg-[var(--warning)]/15 text-[var(--warning-fg)]'
                      : 'bg-[var(--success)]/15 text-[var(--success-fg)]'
                  }`}
                >
                  {priceMismatch ? (
                    <>
                      <AlertTriangle aria-hidden="true" className="size-3" />
                      Kalkulator klien berbeda
                    </>
                  ) : (
                    <>
                      <CheckCircle2 aria-hidden="true" className="size-3" />
                      Server dan klien sama
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">{result.snapshot.summary}</p>
              <div className="divide-y divide-[var(--border)] text-xs">
                {result.lines.map((line, index) => (
                  <div key={`${line.label}-${index}`} className="flex items-start justify-between gap-3 py-1.5">
                    <span className="text-[var(--text-secondary)]">
                      {line.label}
                      {line.detail && <span className="block text-[11px] text-[var(--text-muted)]">{line.detail}</span>}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">{rupiah(line.amount)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 border-t border-[var(--border)] pt-2 text-sm">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{rupiah(result.subtotal)}</span>
                </div>
                {result.discount > 0 && (
                  <div className="flex justify-between text-[var(--success-fg)]">
                    <span>Diskon {result.promoCode}</span>
                    <span className="font-mono tabular-nums">−{rupiah(result.discount)}</span>
                  </div>
                )}
                {result.promoError && <p className="text-xs text-[var(--warning-fg)]">{result.promoError}</p>}
                <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{rupiah(result.total)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </footer>
      </div>
    </div>
  );
}
