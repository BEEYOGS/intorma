import { useMemo, useState } from 'react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { Select } from '../../components/ui/Input';
import { PAPER_PRESETS } from '../../lib/paper-sizes';
import { estimateShippingQuote, type ShippingZoneKey } from '../../lib/shipping-zone';
import { rupiah } from '../../lib/format';

export function UkuranPage() {
  const [zone, setZone] = useState<ShippingZoneKey>('singkawang_pusat');
  const [weightGrams, setWeightGrams] = useState('1500');
  const quote = useMemo(
    () => estimateShippingQuote(zone, Number(weightGrams) || 0),
    [zone, weightGrams],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
            Referensi cetak &amp; pengiriman
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Standar Ukuran &amp; Estimasi Ongkir</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Acuan ukuran cetak standar studio in.torma dan estimasi biaya kirim dari Singkawang.
          </p>
        </div>

        <div className="oc-card overflow-x-auto oc-chat-scrollbar">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              <tr>
                <th className="px-4 py-3">Ukuran</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-right">Dimensi (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {PAPER_PRESETS.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--v2-row-hover)]">
                  <td className="px-4 py-2.5 font-medium text-[var(--v2-text-base)]">{p.label}</td>
                  <td className="px-4 py-2.5 font-mono text-xs uppercase text-[var(--v2-text-faint)]">{p.group}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--v2-text-muted)]">
                    {p.widthCm} × {p.heightCm} cm
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="oc-card grid gap-5 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Estimator Ongkir Singkawang &amp; Kalbar</h2>
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-faint)]">Zona Pengiriman</span>
              <Select aria-label="Zona pengiriman" value={zone} onChange={(e) => setZone(e.target.value as ShippingZoneKey)}>
                <option value="pickup">Ambil di Studio Singkawang</option>
                <option value="singkawang_pusat">Singkawang Tengah / Barat</option>
                <option value="singkawang_pinggir">Singkawang Timur / Utara / Selatan</option>
                <option value="sambas_bengkayang">Sambas / Bengkayang / Pemangkat</option>
                <option value="pontianak">Pontianak / Mempawah / Kubu Raya</option>
                <option value="luar_kalbar">Ekspedisi Nasional (Luar Kalbar)</option>
              </Select>
            </div>
            <label className="block text-xs text-[var(--v2-text-faint)]">
              Estimasi Berat Paket (gram)
              <input
                type="number"
                min={0}
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
          </div>

          <div className="flex flex-col justify-center rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5">
            <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              {quote.label}
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {quote.totalFee === 0 ? 'GRATIS' : rupiah(quote.totalFee)}
            </p>
            <p className="mt-2 text-xs tabular-nums text-[var(--v2-text-muted)]">
              Estimasi sampai: <strong>{quote.etaDays}</strong>
              {quote.weightKg > 0 ? ` · Dihitung ${quote.weightKg} kg` : ''}
            </p>
          </div>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
