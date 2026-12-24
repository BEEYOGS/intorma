'use client';

import { useMemo, useState } from 'react';
import { NextShell } from '../_components/NextShell';
import { Select } from '../../src/components/ui/Input';
import { PAPER_PRESETS } from '../../src/lib/paper-sizes';
import { estimateShippingQuote, type ShippingZoneKey } from '../../src/lib/shipping-zone';
import { rupiah } from '../../src/lib/format';

export default function UkuranPage() {
  const [zone, setZone] = useState<ShippingZoneKey>('singkawang_pusat');
  const [weightGrams, setWeightGrams] = useState('1500');
  const quote = useMemo(
    () => estimateShippingQuote(zone, Number(weightGrams) || 0),
    [zone, weightGrams],
  );

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Referensi cetak &amp; pengiriman
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Standar Ukuran &amp; Estimasi Ongkir</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Acuan ukuran cetak standar studio in.torma dan estimasi biaya kirim dari Singkawang.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Ukuran</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-right">Dimensi (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {PAPER_PRESETS.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-medium">{p.label}</td>
                  <td className="px-4 py-2.5 font-mono text-xs uppercase text-[var(--text-muted)]">{p.group}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {p.widthCm} × {p.heightCm} cm
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card grid gap-5 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold">Estimator Ongkir Singkawang &amp; Kalbar</h2>
            <div>
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Zona Pengiriman</span>
              <Select aria-label="Zona pengiriman" value={zone} onChange={(e) => setZone(e.target.value as ShippingZoneKey)}>
                <option value="pickup">Ambil di Studio Singkawang</option>
                <option value="singkawang_pusat">Singkawang Tengah / Barat</option>
                <option value="singkawang_pinggir">Singkawang Timur / Utara / Selatan</option>
                <option value="sambas_bengkayang">Sambas / Bengkayang / Pemangkat</option>
                <option value="pontianak">Pontianak / Mempawah / Kubu Raya</option>
                <option value="luar_kalbar">Ekspedisi Nasional (Luar Kalbar)</option>
              </Select>
            </div>
            <label className="block text-xs text-[var(--text-muted)]">
              Estimasi Berat Paket (gram)
              <input
                type="number"
                min={0}
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex flex-col justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              {quote.label}
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[var(--accent)] tabular-nums">
              {quote.totalFee === 0 ? 'GRATIS' : rupiah(quote.totalFee)}
            </p>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              Estimasi sampai: <strong>{quote.etaDays}</strong>
              {quote.weightKg > 0 ? ` · Dihitung ${quote.weightKg} kg` : ''}
            </p>
          </div>
        </div>
      </section>
    </NextShell>
  );
}
