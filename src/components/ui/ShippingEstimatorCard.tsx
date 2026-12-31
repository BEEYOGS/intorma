import { useState } from 'react';
import { ChevronDown, Truck } from './d2-icons';
import { Button } from './Button';

interface RateQuote {
  courierName: string;
  serviceName: string;
  duration: string;
  price: number;
}

export function ShippingEstimatorCard() {
  const [open, setOpen] = useState(false);
  const [postal, setPostal] = useState('');
  const [weightGrams, setWeightGrams] = useState('500');
  const [lengthCm, setLengthCm] = useState('30');
  const [widthCm, setWidthCm] = useState('20');
  const [heightCm, setHeightCm] = useState('10');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    chargeableWeightGrams: number;
    weightEngine: string;
    unconfigured?: boolean;
    error?: string;
    pricing?: RateQuote[];
  } | null>(null);

  const handleCalculate = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/shipping/rates', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          destinationPostalCode: postal.replace(/\D+/g, '') || '79123',
          weightGrams: Number(weightGrams) || 0,
          lengthCm: Number(lengthCm) || 0,
          widthCm: Number(widthCm) || 0,
          heightCm: Number(heightCm) || 0,
        }),
      });
      const json = (await res.json()) as NonNullable<typeof result>;
      setResult(json);
    } catch {
      setResult({
        chargeableWeightGrams: 0,
        weightEngine: 'error',
        error: 'Gagal terhubung ke layanan cek berat & ongkir.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-medium text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-text-base)] cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Truck aria-hidden="true" className="size-3.5 text-[var(--v2-text-accent)]" />
          <span>Estimasi berat volumetrik &amp; ongkir</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="space-y-2.5 border-t-[0.5px] border-[var(--v2-border-muted)] p-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <label className="col-span-2 text-[10px] text-[var(--v2-text-faint)] sm:col-span-1">
              Kode pos tujuan
              <input
                inputMode="numeric"
                maxLength={5}
                value={postal}
                onChange={(e) => setPostal(e.target.value.replace(/\D+/g, ''))}
                placeholder="79123"
                className="oc-input mt-1 font-mono"
              />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              Berat aktual (g)
              <input
                inputMode="numeric"
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="oc-input mt-1 font-mono"
              />
            </label>
            <label className="text-[10px] text-[var(--v2-text-faint)]">
              P × L × T (cm)
              <div className="mt-1 grid grid-cols-3 gap-1">
                <input
                  inputMode="numeric"
                  aria-label="Panjang paket cm"
                  value={lengthCm}
                  onChange={(e) => setLengthCm(e.target.value)}
                  className="oc-input px-1.5 text-center font-mono"
                />
                <input
                  inputMode="numeric"
                  aria-label="Lebar paket cm"
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="oc-input px-1.5 text-center font-mono"
                />
                <input
                  inputMode="numeric"
                  aria-label="Tinggi paket cm"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="oc-input px-1.5 text-center font-mono"
                />
              </div>
            </label>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={loading}
            onClick={() => void handleCalculate()}
          >
            {loading ? 'Menghitung…' : 'Hitung berat tagih & cek kurir'}
          </Button>
          {result && (
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-2.5 text-[11px]">
              {result.chargeableWeightGrams > 0 && (
                <p className="font-mono tabular-nums text-[var(--v2-text-base)]">
                  Berat tagih: {result.chargeableWeightGrams.toLocaleString('id-ID')} g
                </p>
              )}
              {result.pricing && result.pricing.length > 0 ? (
                <ul className="mt-1.5 space-y-1 font-mono">
                  {result.pricing.slice(0, 4).map((q, idx) => (
                    <li key={idx} className="flex justify-between gap-2 text-[var(--v2-text-muted)]">
                      <span className="truncate">
                        {q.courierName} {q.serviceName} ({q.duration})
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--v2-text-base)]">
                        Rp{q.price.toLocaleString('id-ID')}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[var(--v2-text-faint)]">
                  {result.unconfigured
                    ? 'Tarif kurir otomatis aktif setelah API pengiriman diaktifkan studio. Berat tagih dihitung akurat untuk estimasi.'
                    : result.error || 'Tarif belum tersedia untuk rute tersebut.'}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
