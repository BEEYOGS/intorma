'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { calculateQuote } from '../../src/lib/pricing';
import { Select } from '../../src/components/ui/Input';
import { rupiah } from '../../src/lib/format';
import type { Service } from '../../src/lib/types';

export function NextCalculatorClient({ services }: { services: Service[] }) {
  const priced = useMemo(() => services.filter((s) => s.price_from > 0), [services]);
  const [serviceId, setServiceId] = useState(priced[0]?.id ?? '');
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [qty, setQty] = useState('1');

  const service = priced.find((s) => s.id === serviceId) ?? priced[0];
  const quote = useMemo(() => {
    if (!service) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected: {} });
  }, [service, qty, widthCm, heightCm]);

  if (!service) {
    return <p className="text-sm text-[var(--v2-text-faint)]">Belum ada layanan dengan harga otomatis.</p>;
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="oc-card space-y-4 p-5">
        <div className="block space-y-1 text-sm">
          <span className="font-medium text-[var(--v2-text-base)]">Layanan</span>
          <Select
            aria-label="Pilih layanan"
            value={service.id}
            onChange={(e) => setServiceId(e.target.value)}
          >
            {priced.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.pricing_model})
              </option>
            ))}
          </Select>
        </div>

        {service.pricing_model === 'area' ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-[var(--v2-text-base)]">Lebar (cm)</span>
              <input
                type="number"
                min={1}
                value={widthCm}
                onChange={(e) => setWidthCm(e.target.value)}
                className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-[var(--v2-text-base)]">Tinggi (cm)</span>
              <input
                type="number"
                min={1}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
          </div>
        ) : (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-[var(--v2-text-base)]">Jumlah ({service.unit_label || 'pcs'})</span>
            <input
              type="number"
              min={service.min_qty || 1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
            />
          </label>
        )}
      </div>

      <div className="oc-card flex flex-col justify-between gap-4 p-5">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--v2-text-faint)]">Estimasi Harga</p>
          {quote?.error ? (
            <p className="text-sm text-[var(--v2-danger-fg)]">{quote.error}</p>
          ) : (
            <>
              <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--v2-text-base)]">
                {rupiah(quote?.price ?? 0)}
              </p>
              <p className="text-xs text-[var(--v2-text-muted)]">{quote?.snapshot?.summary}</p>
            </>
          )}
        </div>
        <Link
          href={`/order?layanan=${encodeURIComponent(service.id)}&w=${encodeURIComponent(widthCm)}&h=${encodeURIComponent(heightCm)}`}
          className="oc-btn-contrast inline-flex min-h-11 items-center justify-center rounded-[4px] px-4 text-sm font-semibold"
        >
          Lanjut Pesan →
        </Link>
      </div>
    </div>
  );
}
