import React, { useMemo, useState } from 'react';
import { Copy, Eye, FileText, Grip, LayoutGrid, Palette, Ruler, ScanLine, ShieldCheck, Tags } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import {
  buildFileName,
  contrastGrade,
  contrastRatio,
  preflightCheck,
  productionLabel,
} from '../../lib/design-tools';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import {
  LENGTH_UNITS,
  convertLength,
  eyeletPlan,
  imposeSheet,
  printNote,
  viewingRecommendation,
  type LengthUnit,
} from '../../lib/print-tools';

const numberValue = (raw: string): number => {
  const parsed = Number(String(raw).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};

function ToolCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4 sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] text-[var(--v2-text-muted)]">
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">{title}</h2>
          <p className="mt-0.5 text-xs text-[var(--v2-text-muted)]">{description}</p>
        </div>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--v2-border-base)] py-1.5 last:border-b-0">
      <dt className="text-xs text-[var(--v2-text-muted)]">{label}</dt>
      <dd className="font-mono text-sm text-[var(--v2-text-base)]">{value}</dd>
    </div>
  );
}

function useCopy() {
  const { showToast } = useToast();
  return async (text: string) => {
    const result = await copyText(text);
    if (result.ok) {
      showToast('Ringkasan disalin ke clipboard.', 'success');
    } else {
      showToast(copyFailureMessage('ringkasan', result), 'error');
    }
  };
}

export function AdminDesignToolsPage() {
  const copy = useCopy();

  // 1. Konversi satuan & luas
  const [lengthValue, setLengthValue] = useState('300');
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('cm');
  const [heightValue, setHeightValue] = useState('100');
  const conversion = useMemo(() => {
    const heightMm = numberValue(heightValue) > 0
      ? (numberValue(heightValue) * (LENGTH_UNITS.find((unit) => unit.value === lengthUnit)?.toMm ?? 1))
      : null;
    return convertLength(numberValue(lengthValue), lengthUnit, heightMm);
  }, [lengthValue, lengthUnit, heightValue]);

  // 2. Mata ayam
  const [bannerWidth, setBannerWidth] = useState('300');
  const [bannerHeight, setBannerHeight] = useState('100');
  const [eyeletSpacing, setEyeletSpacing] = useState('50');
  const plan = useMemo(
    () => eyeletPlan(numberValue(bannerWidth), numberValue(bannerHeight), numberValue(eyeletSpacing)),
    [bannerWidth, bannerHeight, eyeletSpacing],
  );

  // 3. Imposition / N-up
  const [sheetWidth, setSheetWidth] = useState('320');
  const [sheetHeight, setSheetHeight] = useState('480');
  const [itemWidth, setItemWidth] = useState('90');
  const [itemHeight, setItemHeight] = useState('55');
  const [gapMm, setGapMm] = useState('0');
  const [marginMm, setMarginMm] = useState('0');
  const imposition = useMemo(
    () =>
      imposeSheet({
        sheetWidthMm: numberValue(sheetWidth),
        sheetHeightMm: numberValue(sheetHeight),
        itemWidthMm: numberValue(itemWidth),
        itemHeightMm: numberValue(itemHeight),
        gapMm: numberValue(gapMm),
        marginMm: numberValue(marginMm),
      }),
    [sheetWidth, sheetHeight, itemWidth, itemHeight, gapMm, marginMm],
  );

  // 4. Jarak baca & DPI
  const [distanceM, setDistanceM] = useState('1');
  const viewing = useMemo(() => viewingRecommendation(numberValue(distanceM)), [distanceM]);

  // 5. Pre-flight resolusi & bleed
  const [preflight, setPreflight] = useState({
    widthCm: '100',
    heightCm: '50',
    pxWidth: '6000',
    pxHeight: '3000',
    targetDpi: '300',
    bleedMm: '3',
  });
  const updatePreflight = (key: keyof typeof preflight, value: string) =>
    setPreflight((prev) => ({ ...prev, [key]: value }));
  const preflightResult = useMemo(
    () =>
      preflightCheck({
        widthCm: numberValue(preflight.widthCm),
        heightCm: numberValue(preflight.heightCm),
        pxWidth: numberValue(preflight.pxWidth),
        pxHeight: numberValue(preflight.pxHeight),
        targetDpi: numberValue(preflight.targetDpi),
        bleedMm: numberValue(preflight.bleedMm),
      }),
    [preflight],
  );

  // 6. Penamaan file produksi
  const [fileName, setFileName] = useState({
    orderCode: 'INT-011226001',
    customer: 'Budi Santoso',
    item: 'Banner',
    version: '1',
    extension: 'pdf',
  });
  const updateFileName = (key: keyof typeof fileName, value: string) =>
    setFileName((prev) => ({ ...prev, [key]: value }));
  const normalizedFileName = buildFileName(fileName);

  // 7. Label produksi
  const [label, setLabel] = useState({
    spkNo: 'SPK-011226001',
    orderCode: 'INT-011226001',
    customer: 'Budi Santoso',
    item: 'Banner flexi',
    size: '300 x 100 cm',
    quantity: '1',
    deadline: '',
    designer: 'Dinda',
    note: 'Mata ayam 50 cm',
  });
  const updateLabel = (key: keyof typeof label, value: string) =>
    setLabel((prev) => ({ ...prev, [key]: value }));
  const labelText = productionLabel(label);

  // 8. Kontras warna
  const [fgColor, setFgColor] = useState('#111111');
  const [bgColor, setBgColor] = useState('#ffffff');
  const ratio = contrastRatio(fgColor, bgColor);
  const ratioNote = ratio ? 'Kontras ' + ratio + ':1 — ' + contrastGrade(ratio) : 'Warna tidak valid.';

  const conversionNote = conversion
    ? printNote({
        title: 'Ringkasan ukuran cetak',
        lines: [
          ['Ukuran', `${lengthValue} ${lengthUnit} x ${heightValue} ${lengthUnit}`],
          ['Sentimeter', `${conversion.cm} cm`],
          ['Luas', conversion.areaM2 ? `${conversion.areaM2} m2` : '-'],
          ['Piksel 300 DPI', `${conversion.pixels[300]} px`],
        ],
      })
    : '';

  const eyeletNote = plan.count
    ? printNote({
        title: 'Ringkasan mata ayam',
        lines: [
          ['Ukuran', `${bannerWidth} x ${bannerHeight} cm`],
          ['Jarak', `${plan.spacingCm} cm`],
          ['Jumlah', `${plan.count} titik`],
          ['Keliling', `${plan.perimeterM} m`],
        ],
      })
    : '';

  const imposeNote = imposition.best
    ? printNote({
        title: 'Ringkasan imposition',
        lines: [
          ['Bahan', `${sheetWidth} x ${sheetHeight} mm`],
          ['Desain', `${itemWidth} x ${itemHeight} mm`],
          ['Muatan', `${imposition.best.count} pcs`],
          ['Grid', `${imposition.best.columns} kolom x ${imposition.best.rows} baris`],
          ['Waste', `${imposition.best.wastePercent}%`],
        ],
      })
    : '';

  const viewingNote = viewing.dpi
    ? printNote({
        title: 'Ringkasan jarak baca',
        lines: [
          ['Jarak', `${viewing.distanceM} m`],
          ['DPI minimum', `${viewing.dpi} dpi`],
          ['Huruf minimum', `${viewing.minTextMm} mm (${viewing.minTextPt} pt)`],
        ],
      })
    : '';

  return (
    <AdminShell active="tools" title="Studio Desain">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex items-start gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3.5">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-success-fg)]" />
          <p className="text-xs text-[var(--v2-text-muted)]">
            Semua perhitungan berjalan di browser ini — tidak ada data pelanggan yang
            dikirim ke server. Salin ringkasan hasil ke catatan SPK atau WhatsApp tim produksi.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ToolCard
            icon={Ruler}
            title="Konversi satuan & luas"
            description="mm, cm, meter, inci, piksel 72/150/300 DPI, dan luas m²."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="tool-length" label="Nilai">
                <Input
                  id="tool-length"
                  inputMode="decimal"
                  value={lengthValue}
                  onChange={(event) => setLengthValue(event.target.value)}
                />
              </FormField>
              <FormField id="tool-unit" label="Satuan">
                <Select
                  id="tool-unit"
                  value={lengthUnit}
                  onChange={(event) => setLengthUnit(event.target.value as LengthUnit)}
                >
                  {LENGTH_UNITS.map((unit) => (
                    <option key={unit.value} value={unit.value}>{unit.label}</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="tool-height" label="Tinggi (opsional)">
                <Input
                  id="tool-height"
                  inputMode="decimal"
                  value={heightValue}
                  onChange={(event) => setHeightValue(event.target.value)}
                />
              </FormField>
            </div>
            {conversion ? (
              <>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <ResultRow label="Milimeter" value={`${conversion.mm} mm`} />
                  <ResultRow label="Sentimeter" value={`${conversion.cm} cm`} />
                  <ResultRow label="Meter" value={`${conversion.m} m`} />
                  <ResultRow label="Inci" value={`${conversion.inch} in`} />
                  <ResultRow label="Luas" value={conversion.areaM2 ? `${conversion.areaM2} m²` : 'isi tinggi'} />
                  <ResultRow label="72 DPI" value={`${conversion.pixels[72]} px`} />
                  <ResultRow label="150 DPI" value={`${conversion.pixels[150]} px`} />
                  <ResultRow label="300 DPI" value={`${conversion.pixels[300]} px`} />
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(conversionNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                Isi nilai lebih dari 0 (maksimal 100 meter).
              </p>
            )}
          </ToolCard>

          <ToolCard
            icon={Grip}
            title="Kalkulator mata ayam"
            description="Titik sepanjang keliling banner; sisi terpendek minimal 20 cm."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="tool-banner-w" label="Lebar (cm)">
                <Input id="tool-banner-w" inputMode="decimal" value={bannerWidth} onChange={(event) => setBannerWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-banner-h" label="Tinggi (cm)">
                <Input id="tool-banner-h" inputMode="decimal" value={bannerHeight} onChange={(event) => setBannerHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-eyelet-gap" label="Jarak (cm)">
                <Input id="tool-eyelet-gap" inputMode="decimal" value={eyeletSpacing} onChange={(event) => setEyeletSpacing(event.target.value)} />
              </FormField>
            </div>
            {plan.error ? (
              <p className="text-xs text-[var(--v2-danger-fg)]">{plan.error}</p>
            ) : (
              <>
                <div className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
                  <svg
                    viewBox={`-6 -6 ${numberValue(bannerWidth) + 12} ${numberValue(bannerHeight) + 12}`}
                    role="img"
                    aria-label={`Diagram mata ayam: ${plan.count} titik`}
                    className="h-40 w-full"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={numberValue(bannerWidth)}
                      height={numberValue(bannerHeight)}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                    {plan.points.map((point, index) => (
                      <circle
                        key={`${point.edge}-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r={Math.max(numberValue(bannerWidth), numberValue(bannerHeight)) * 0.012}
                        className="fill-[var(--v2-success-fg)]"
                      />
                    ))}
                  </svg>
                </div>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <ResultRow label="Total titik" value={`${plan.count} mata ayam`} />
                  <ResultRow label="Per sisi" value={`atas ${plan.perEdge.top} · bawah ${plan.perEdge.bottom} · kiri ${plan.perEdge.left} · kanan ${plan.perEdge.right}`} />
                  <ResultRow label="Keliling" value={`${plan.perimeterM} m`} />
                  <ResultRow label="Jarak dipakai" value={`${plan.spacingCm} cm`} />
                </dl>
                {plan.warning && (
                  <p className="text-xs text-[var(--v2-warning-fg)]">{plan.warning}</p>
                )}
                <Button variant="secondary" size="sm" onClick={() => copy(eyeletNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>

          <ToolCard
            icon={LayoutGrid}
            title="Imposition / N-up"
            description="Berapa desain muat dalam satu lembar atau roll, beserta waste-nya."
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <FormField id="tool-sheet-w" label="Bahan (mm)">
                <Input id="tool-sheet-w" inputMode="decimal" value={sheetWidth} onChange={(event) => setSheetWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-sheet-h" label="Tinggi bahan">
                <Input id="tool-sheet-h" inputMode="decimal" value={sheetHeight} onChange={(event) => setSheetHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-item-w" label="Desain (mm)">
                <Input id="tool-item-w" inputMode="decimal" value={itemWidth} onChange={(event) => setItemWidth(event.target.value)} />
              </FormField>
              <FormField id="tool-item-h" label="Tinggi desain">
                <Input id="tool-item-h" inputMode="decimal" value={itemHeight} onChange={(event) => setItemHeight(event.target.value)} />
              </FormField>
              <FormField id="tool-gap" label="Gap (mm)">
                <Input id="tool-gap" inputMode="decimal" value={gapMm} onChange={(event) => setGapMm(event.target.value)} />
              </FormField>
              <FormField id="tool-margin" label="Margin (mm)">
                <Input id="tool-margin" inputMode="decimal" value={marginMm} onChange={(event) => setMarginMm(event.target.value)} />
              </FormField>
            </div>
            {imposition.error || !imposition.best ? (
              <p className="text-xs text-[var(--v2-danger-fg)]">
                {imposition.error ?? 'Tidak ada kombinasi yang muat.'}
              </p>
            ) : (
              <>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <ResultRow label="Paling banyak" value={`${imposition.best.count} pcs`} />
                  <ResultRow
                    label="Susunan"
                    value={`${imposition.best.columns} x ${imposition.best.rows} (${imposition.best.orientation === 'rotated' ? 'diputar 90°' : 'normal'})`}
                  />
                  <ResultRow label="Waste bahan" value={`${imposition.best.wastePercent}%`} />
                  <ResultRow label="Luas bahan" value={`${imposition.sheetAreaM2} m²`} />
                  {imposition.alternative && (
                    <ResultRow
                      label="Alternatif"
                      value={`${imposition.alternative.count} pcs (${imposition.alternative.orientation === 'rotated' ? 'diputar' : 'normal'})`}
                    />
                  )}
                </dl>
                <Button variant="secondary" size="sm" onClick={() => copy(imposeNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>

          <ToolCard
            icon={Eye}
            title="Jarak baca & DPI"
            description="Rekomendasi resolusi dan ukuran huruf minimum menurut jarak pembaca."
          >
            <FormField id="tool-distance" label="Jarak baca (meter)">
              <Input id="tool-distance" inputMode="decimal" value={distanceM} onChange={(event) => setDistanceM(event.target.value)} />
            </FormField>
            {viewing.error ? (
              <p className="text-xs text-[var(--v2-danger-fg)]">{viewing.error}</p>
            ) : (
              <>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <ResultRow label="DPI minimum" value={`${viewing.dpi} dpi`} />
                  <ResultRow label="Huruf minimum" value={`${viewing.minTextMm} mm / ${viewing.minTextPt} pt`} />
                  <ResultRow label="Media acuan" value={viewing.mediaHint} />
                </dl>
                <p className="text-xs text-[var(--v2-text-muted)]">
                  Acuan: 300 DPI nyaman pada 25 cm, tinggi huruf ±1 inci per 10 kaki jarak baca.
                </p>
                <Button variant="secondary" size="sm" onClick={() => copy(viewingNote)}>
                  <Copy className="size-3.5" /> Salin ringkasan
                </Button>
              </>
            )}
          </ToolCard>
          <ToolCard
            icon={ScanLine}
            title="Pre-flight resolusi & bleed"
            description="Cek DPI efektif, ukuran piksel wajib, bleed, dan safe area sebelum kirim ke produksi."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="pf-width" label="Lebar cetak (cm)">
                <Input id="pf-width" inputMode="decimal" value={preflight.widthCm} onChange={(event) => updatePreflight('widthCm', event.target.value)} />
              </FormField>
              <FormField id="pf-height" label="Tinggi cetak (cm)">
                <Input id="pf-height" inputMode="decimal" value={preflight.heightCm} onChange={(event) => updatePreflight('heightCm', event.target.value)} />
              </FormField>
              <FormField id="pf-dpi" label="Target DPI">
                <Input id="pf-dpi" inputMode="numeric" value={preflight.targetDpi} onChange={(event) => updatePreflight('targetDpi', event.target.value)} />
              </FormField>
              <FormField id="pf-px-w" label="Lebar file (px)">
                <Input id="pf-px-w" inputMode="numeric" value={preflight.pxWidth} onChange={(event) => updatePreflight('pxWidth', event.target.value)} />
              </FormField>
              <FormField id="pf-px-h" label="Tinggi file (px)">
                <Input id="pf-px-h" inputMode="numeric" value={preflight.pxHeight} onChange={(event) => updatePreflight('pxHeight', event.target.value)} />
              </FormField>
              <FormField id="pf-bleed" label="Bleed (mm)">
                <Input id="pf-bleed" inputMode="decimal" value={preflight.bleedMm} onChange={(event) => updatePreflight('bleedMm', event.target.value)} />
              </FormField>
            </div>
            {!preflightResult ? (
              <p className="text-xs text-[var(--v2-danger-fg)]">Isi ukuran dan piksel lebih dari 0.</p>
            ) : (
              <>
                <div className={preflightResult.status === 'ok' ? 'rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2' : preflightResult.status === 'warn' ? 'rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-3 py-2' : 'rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2'}>
                  <p className="font-mono text-xs font-semibold">{preflightResult.status === 'ok' ? 'LOLOS PRE-FLIGHT' : preflightResult.status === 'warn' ? 'PERLU DICEK' : 'BERISIKO CETAK'}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">DPI efektif {preflightResult.effectiveDpi} · safe area {preflightResult.safeAreaMm} mm</p>
                </div>
                <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
                  <ResultRow label="Piksel wajib" value={preflightResult.requiredWidthPx + ' x ' + preflightResult.requiredHeightPx + ' px'} />
                  <ResultRow label="Dengan bleed" value={preflightResult.bleedWidthPx + ' x ' + preflightResult.bleedHeightPx + ' px'} />
                  <ResultRow label="Status" value={preflightResult.status === 'ok' ? 'Aman' : preflightResult.status === 'warn' ? 'Perlu perbaikan' : 'Jangan cetak'} />
                </dl>
                <ul className="space-y-1 text-xs text-[var(--v2-text-muted)]">
                  {preflightResult.messages.map((message) => (
                    <li key={message}>• {message}</li>
                  ))}
                </ul>
                <Button variant="secondary" size="sm" onClick={() => copy(preflightResult.messages.join(' ') + ' DPI efektif: ' + preflightResult.effectiveDpi + '.')}>
                  <Copy className="size-3.5" /> Salin hasil
                </Button>
              </>
            )}
          </ToolCard>

          <ToolCard
            icon={FileText}
            title="Penamaan file produksi"
            description="Nama file konsisten: kode pesanan, pelanggan, item, versi, dan ekstensi."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="fn-order" label="Kode pesanan">
                <Input id="fn-order" value={fileName.orderCode} onChange={(event) => updateFileName('orderCode', event.target.value)} />
              </FormField>
              <FormField id="fn-customer" label="Pelanggan">
                <Input id="fn-customer" value={fileName.customer} onChange={(event) => updateFileName('customer', event.target.value)} />
              </FormField>
              <FormField id="fn-item" label="Item">
                <Input id="fn-item" value={fileName.item} onChange={(event) => updateFileName('item', event.target.value)} />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField id="fn-version" label="Versi">
                  <Input id="fn-version" inputMode="numeric" value={fileName.version} onChange={(event) => updateFileName('version', event.target.value)} />
                </FormField>
                <FormField id="fn-ext" label="Ekstensi">
                  <Input id="fn-ext" value={fileName.extension} onChange={(event) => updateFileName('extension', event.target.value)} />
                </FormField>
              </div>
            </div>
            <div className="rounded-[4px] border-[0.5px] border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] px-3 py-2.5">
              <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">HASIL</p>
              <p className="mt-1 break-all font-mono text-xs font-semibold text-[var(--v2-text-base)]">{normalizedFileName}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => copy(normalizedFileName)}>
              <Copy className="size-3.5" /> Salin nama file
            </Button>
          </ToolCard>

          <ToolCard
            icon={Tags}
            title="Label produksi"
            description="Teks label siap tempel untuk berkas kerja, roll, atau meja finishing."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="lb-spk" label="SPK">
                <Input id="lb-spk" value={label.spkNo} onChange={(event) => updateLabel('spkNo', event.target.value)} />
              </FormField>
              <FormField id="lb-order" label="Kode pesanan">
                <Input id="lb-order" value={label.orderCode} onChange={(event) => updateLabel('orderCode', event.target.value)} />
              </FormField>
              <FormField id="lb-customer" label="Pelanggan">
                <Input id="lb-customer" value={label.customer} onChange={(event) => updateLabel('customer', event.target.value)} />
              </FormField>
              <FormField id="lb-item" label="Item">
                <Input id="lb-item" value={label.item} onChange={(event) => updateLabel('item', event.target.value)} />
              </FormField>
              <FormField id="lb-size" label="Ukuran">
                <Input id="lb-size" value={label.size} onChange={(event) => updateLabel('size', event.target.value)} />
              </FormField>
              <FormField id="lb-qty" label="Qty">
                <Input id="lb-qty" value={label.quantity} onChange={(event) => updateLabel('quantity', event.target.value)} />
              </FormField>
              <FormField id="lb-designer" label="Desainer">
                <Input id="lb-designer" value={label.designer} onChange={(event) => updateLabel('designer', event.target.value)} />
              </FormField>
              <FormField id="lb-deadline" label="Deadline">
                <Input id="lb-deadline" value={label.deadline} onChange={(event) => updateLabel('deadline', event.target.value)} />
              </FormField>
            </div>
            <FormField id="lb-note" label="Catatan finishing">
              <Input id="lb-note" value={label.note} onChange={(event) => updateLabel('note', event.target.value)} />
            </FormField>
            <pre className="oc-chat-scrollbar max-h-48 overflow-auto whitespace-pre-wrap rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 font-mono text-[10px] leading-relaxed text-[var(--v2-text-muted)]">{labelText}</pre>
            <Button variant="secondary" size="sm" onClick={() => copy(labelText)}>
              <Copy className="size-3.5" /> Salin label
            </Button>
          </ToolCard>

          <ToolCard
            icon={Palette}
            title="Kontras teks WCAG"
            description="Pastikan teks tetap terbaca di banner, poster, dan layar."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="ct-fg" label="Warna teks">
                <div className="flex gap-2">
                  <input type="color" value={fgColor} onChange={(event) => setFgColor(event.target.value)} className="h-9 w-10 rounded border border-[var(--v2-border-base)] bg-transparent" aria-label="Pilih warna teks" />
                  <Input id="ct-fg" value={fgColor} onChange={(event) => setFgColor(event.target.value)} />
                </div>
              </FormField>
              <FormField id="ct-bg" label="Warna latar">
                <div className="flex gap-2">
                  <input type="color" value={bgColor} onChange={(event) => setBgColor(event.target.value)} className="h-9 w-10 rounded border border-[var(--v2-border-base)] bg-transparent" aria-label="Pilih warna latar" />
                  <Input id="ct-bg" value={bgColor} onChange={(event) => setBgColor(event.target.value)} />
                </div>
              </FormField>
            </div>
            <div className="rounded-md border border-[var(--v2-border-base)] p-4 text-center" style={{ backgroundColor: bgColor, color: fgColor }}>
              <p className="text-sm font-semibold">Contoh teks produksi</p>
              <p className="text-xs">Ukuran kecil harus tetap terbaca.</p>
            </div>
            <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
              <ResultRow label="Rasio kontras" value={ratio ? ratio + ':1' : '-'} />
              <ResultRow label="Level WCAG" value={ratio ? contrastGrade(ratio) : '-'} />
              <ResultRow label="Target teks normal" value="Minimal 4.5:1" />
            </dl>
            <Button variant="secondary" size="sm" onClick={() => copy(ratioNote)} disabled={!ratio}>
              <Copy className="size-3.5" /> Salin hasil
            </Button>
          </ToolCard>
        </div>
      </div>
    </AdminShell>
  );
}
