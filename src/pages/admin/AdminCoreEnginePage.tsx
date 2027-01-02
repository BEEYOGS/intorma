import React, { useMemo, useState } from 'react';
import { Copy, ShieldCheck, Sparkles, Zap } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { copyText } from '../../lib/clipboard';
import {
  analyzeColorPrintGamut,
  computeSmartCoreQuote,
  CORE_PRODUCTS,
  evaluatePrintReadiness,
  type CoreProductId,
} from '../../lib/intorma-core-engine';

const fmtRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

export function AdminCoreEnginePage() {
  // 1. Color Gamut Simulator (powered by culori MIT)
  const [hexInput, setHexInput] = useState('#f97316');
  const gamut = useMemo(() => analyzeColorPrintGamut(hexInput), [hexInput]);

  // 2. Smart Quote & Material Engine
  const [productId, setProductId] = useState<CoreProductId>('spanduk');
  const [widthCm, setWidthCm] = useState('300');
  const [heightCm, setHeightCm] = useState('100');
  const [qty, setQty] = useState('5');
  const [rush, setRush] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [copiedWa, setCopiedWa] = useState(false);

  const quote = useMemo(
    () =>
      computeSmartCoreQuote({
        productId,
        widthCm: Number(widthCm) || 100,
        heightCm: Number(heightCm) || 100,
        qty: Number(qty) || 1,
        rush,
        customerName,
      }),
    [productId, widthCm, heightCm, qty, rush, customerName],
  );

  // 3. Smart Print Readiness Score (linked live to color Delta-E!)
  const [dpi, setDpi] = useState('300');
  const [bleedMm, setBleedMm] = useState('3');
  const [safeMm, setSafeMm] = useState('5');
  const [isCmyk, setIsCmyk] = useState(true);
  const [fontsOutlined, setFontsOutlined] = useState(true);

  const readiness = useMemo(
    () =>
      evaluatePrintReadiness({
        dpi: Number(dpi) || 72,
        widthCm: Number(widthCm) || 21,
        bleedMm: Number(bleedMm) || 0,
        safeMm: Number(safeMm) || 0,
        isCmyk,
        fontsOutlined,
        colorDeltaE: gamut.deltaE,
      }),
    [dpi, widthCm, bleedMm, safeMm, isCmyk, fontsOutlined, gamut.deltaE],
  );

  const applyProduct = (id: CoreProductId) => {
    const spec = CORE_PRODUCTS.find((p) => p.id === id);
    if (!spec) return;
    setProductId(id);
    setWidthCm(String(spec.defaultWcm));
    setHeightCm(String(spec.defaultHcm));
  };

  const copyWaQuote = async () => {
    const res = await copyText(quote.waMessage);
    if (res.ok) {
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 1600);
    }
  };

  return (
    <AdminShell active="core-engine" title="Core Engine">
      <div className="space-y-6">
        {/* Hero */}
        <section className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-lg border border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--v2-text-accent)]/70 to-transparent"
          />
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
              <Zap className="size-3.5" aria-hidden="true" />
              Powered by culori (MIT) + in.torma Core Engine v1
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">
              in.torma Core Engine
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-[var(--v2-text-muted)]">
              Satu mesin terpadu untuk simulasi gamut warna cetak (OKLCH, CIELAB, Delta-E CIEDE2000), kalkulator harga &amp; material otomatis, skor kesiapan cetak 0–100, serta generator penawaran WhatsApp.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-4 py-3">
            <div className="text-right">
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Print Readiness</p>
              <p className="text-xl font-bold text-[var(--v2-text-accent)]">{readiness.score}/100</p>
            </div>
            <span
              className={`inline-flex size-11 items-center justify-center rounded-lg border font-mono text-xl font-black ${
                readiness.grade === 'A'
                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                  : readiness.grade === 'B'
                    ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                    : readiness.grade === 'C'
                      ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                      : 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
              }`}
            >
              {readiness.grade}
            </span>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. PERCEPTUAL COLOR & PRINT GAMUT ENGINE */}
          <section className="space-y-4 rounded-lg border border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
                <h3 className="text-base font-semibold">Color Science &amp; Print Gamut (culori)</h3>
              </div>
              <span
                className={`rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  gamut.risk === 'Aman'
                    ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                    : gamut.risk === 'Geser Ringan'
                      ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                      : 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                }`}
              >
                ΔE {gamut.deltaE} · {gamut.risk}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={gamut.inputHex}
                onChange={(e) => setHexInput(e.target.value)}
                aria-label="Pilih warna"
                className="h-11 w-14 cursor-pointer rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1"
              />
              <input
                value={hexInput}
                onChange={(e) => setHexInput(e.target.value)}
                placeholder="#f97316"
                className="min-h-11 w-32 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm text-[var(--v2-text-base)]"
              />
              <div className="flex flex-wrap gap-1.5">
                {['#f97316', '#00ff88', '#3b82f6', '#ff00ff', '#18181b'].map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => setHexInput(sw)}
                    title={`Uji ${sw}`}
                    className="size-8 cursor-pointer rounded-md border border-[var(--v2-border-strong)]"
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[var(--v2-border-base)]">
              <div className="flex h-24 flex-col justify-end p-3" style={{ backgroundColor: gamut.inputHex }}>
                <span className="inline-block w-fit rounded bg-black/55 px-2 py-0.5 font-mono text-[10px] text-[var(--v2-text-base)]">
                  Layar RGB · {gamut.inputHex}
                </span>
              </div>
              <div className="flex h-24 flex-col justify-end p-3" style={{ backgroundColor: gamut.simulatedPrintHex }}>
                <span className="inline-block w-fit rounded bg-black/55 px-2 py-0.5 font-mono text-[10px] text-[var(--v2-text-base)]">
                  Simulasi Cetak · {gamut.simulatedPrintHex}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5 font-mono text-[11px]">
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">CMYK</span><span className="font-semibold">{gamut.cmykLabel}</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">OKLCH</span><span className="font-semibold">{gamut.oklchLabel}</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">CIELAB</span><span className="font-semibold">{gamut.labLabel}</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">RGB</span><span className="font-semibold">{gamut.rgbLabel}</span></div>
            </div>
            <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{gamut.advice}</p>
          </section>

          {/* 2. SMART PRINT READINESS SCORE */}
          <section className="space-y-4 rounded-lg border border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
              <h3 className="text-base font-semibold">Print Readiness Evaluator (0–100)</h3>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">DPI File
                <input type="number" value={dpi} onChange={(e) => setDpi(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">Bleed (mm)
                <input type="number" value={bleedMm} onChange={(e) => setBleedMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">Safe (mm)
                <input type="number" value={safeMm} onChange={(e) => setSafeMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={isCmyk} onChange={(e) => setIsCmyk(e.target.checked)} className="size-4 accent-[var(--v2-bg-accent)]" />
                Mode warna CMYK
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={fontsOutlined} onChange={(e) => setFontsOutlined(e.target.checked)} className="size-4 accent-[var(--v2-bg-accent)]" />
                Font Convert Curves / Outline
              </label>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${readiness.score}%`,
                  backgroundColor:
                    readiness.score >= 90 ? 'var(--v2-success-fg)' : readiness.score >= 75 ? 'var(--v2-info-fg)' : readiness.score >= 55 ? 'var(--v2-warning-fg)' : 'var(--v2-danger-fg)',
                }}
              />
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 text-xs">
              {readiness.issues.length === 0 ? (
                <p className="font-semibold text-[var(--v2-success-fg)]">Semua parameter optimal! File siap naik cetak tanpa risiko.</p>
              ) : (
                readiness.issues.map((issue) => (
                  <p key={issue} className="text-[var(--v2-text-muted)]">• {issue}</p>
                ))
              )}
            </div>
          </section>
        </div>

        {/* 3. SMART QUOTE, MATERIAL & WA FORMATTER */}
        <section className="grid gap-6 rounded-lg border border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <h3 className="text-base font-semibold">Smart Quote, Material &amp; Bundle Engine</h3>
            <div className="flex flex-wrap gap-1.5">
              {CORE_PRODUCTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyProduct(p.id)}
                  className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                    productId === p.id
                      ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                  }`}
                >
                  {p.label.split(' (')[0]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-xs text-[var(--v2-text-muted)]">Lebar (cm)
                <input type="number" value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">Tinggi (cm)
                <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">Jumlah ({quote.product.unit})
                <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">Nama Klien
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Opsional" className="mt-1 min-h-11 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--v2-text-muted)]">
              <input type="checkbox" checked={rush} onChange={(e) => setRush(e.target.checked)} className="size-4 accent-[var(--v2-bg-accent)]" />
              Layanan Express / Kilat (+35%, prioritas produksi)
            </label>
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 font-mono text-xs sm:grid-cols-4">
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">Total</span><span className="text-base font-bold text-[var(--v2-text-accent)]">{fmtRp(quote.total)}</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">DP 50%</span><span className="font-semibold">{fmtRp(quote.dp50)}</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">Bahan (+Waste)</span><span className="font-semibold">{quote.totalAreaWithWasteM2} m²</span></div>
              <div><span className="block text-[10px] text-[var(--v2-text-muted)]">Estimasi</span><span className="font-semibold">~{quote.estHours} jam</span></div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-mono uppercase text-[var(--v2-text-muted)]">Saran Upsell:</span>
              {quote.bundleSuggestions.map((b) => (
                <span key={b} className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-0.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
                  + {b}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">Draft Penawaran WhatsApp</p>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--v2-text-muted)]">
                {quote.waMessage}
              </pre>
            </div>
            <button
              type="button"
              onClick={() => void copyWaQuote()}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]"
            >
              <Copy className="size-4" aria-hidden="true" />
              {copiedWa ? 'Pesan WA Tersalin!' : 'Salin Draft Penawaran WA'}
            </button>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
