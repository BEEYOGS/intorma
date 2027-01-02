import { useState } from 'react';
import { CheckCircle2, FileCheck2, ShieldAlert } from './d2-icons';
import { StudioModal } from './StudioModal';
import { Button } from './Button';
import { ARTWORK_CHECKLIST_ITEMS, artworkChecklistProgress } from '../../lib/order-checklist';
import { validateArtworkResolution } from '../../lib/artwork-validator';
import { checkPrintText } from '../../lib/text-print-check';

interface ArtworkChecklistModalProps {
  open: boolean;
  onClose: () => void;
}

export function ArtworkChecklistModal({ open, onClose }: ArtworkChecklistModalProps) {
  const [checked, setChecked] = useState<string[]>(['format', 'typo']);
  const [pixelW, setPixelW] = useState('2400');
  const [pixelH, setPixelH] = useState('1600');
  const [printW, setPrintW] = useState('30');
  const [printH, setPrintH] = useState('20');
  const [largeFormat, setLargeFormat] = useState(false);
  const [sampleText, setSampleText] = useState('');

  const toggle = (id: string) => {
    setChecked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const progress = artworkChecklistProgress(checked);
  const dpiCheck = validateArtworkResolution({
    pixelWidth: Number(pixelW) || 0,
    pixelHeight: Number(pixelH) || 0,
    printWidthCm: Number(printW) || 1,
    printHeightCm: Number(printH) || 1,
    isLargeFormat: largeFormat,
  });
  const textIssues = sampleText.trim() ? checkPrintText(sampleText) : [];

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      eyebrow="Cek cepat sebelum upload"
      title="Checklist kesiapan file"
      maxWidthClass="max-w-lg"
      footer={
        <Button size="sm" onClick={onClose}>
          Selesai &amp; lanjut pesan
        </Button>
      }
    >
      <div className="space-y-5">
        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--v2-text-base)]">
              Progres kesiapan ({progress.checked}/{progress.total})
            </span>
            <span
              className={`font-mono font-semibold ${
                progress.criticalReady ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
              }`}
            >
              {progress.percent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
            <div
              className="h-full rounded-[2px] bg-[var(--v2-bg-accent)] transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>

        {/* Checklist items */}
        <ul className="space-y-2">
          {ARTWORK_CHECKLIST_ITEMS.map((item) => {
            const isChecked = checked.includes(item.id);
            return (
              <li key={item.id}>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-3 transition-colors hover:border-[var(--v2-border-strong)]">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggle(item.id)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
                      {item.label}
                      {item.critical && (
                        <span className="rounded-full bg-[var(--v2-bg-layer-02)] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[var(--v2-text-base)]">
                          Wajib
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--v2-text-muted)]">{item.hint}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>

        {/* Quick DPI Estimator */}
        <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--v2-text-base)]">
              <FileCheck2 aria-hidden="true" className="size-3.5 text-[var(--v2-text-base)]" />
              Cek cepat ketajaman gambar (DPI)
            </p>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--v2-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={largeFormat}
                onChange={(e) => setLargeFormat(e.target.checked)}
              />
              Spanduk besar
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--v2-text-muted)]">Lebar (px)</span>
              <input
                type="number"
                value={pixelW}
                onChange={(e) => setPixelW(e.target.value)}
                className="w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1.5 font-mono text-base sm:text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--v2-text-muted)]">Tinggi (px)</span>
              <input
                type="number"
                value={pixelH}
                onChange={(e) => setPixelH(e.target.value)}
                className="w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1.5 font-mono text-base sm:text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--v2-text-muted)]">Cetak L (cm)</span>
              <input
                type="number"
                value={printW}
                onChange={(e) => setPrintW(e.target.value)}
                className="w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1.5 font-mono text-base sm:text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[var(--v2-text-muted)]">Cetak T (cm)</span>
              <input
                type="number"
                value={printH}
                onChange={(e) => setPrintH(e.target.value)}
                className="w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1.5 font-mono text-base sm:text-xs"
              />
            </label>
          </div>

          <div className="flex items-start gap-2 rounded-md bg-[var(--v2-bg-base)] px-3 py-2 text-xs">
            {dpiCheck.readyToPrint ? (
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-success-fg)]" />
            ) : (
              <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-warning-fg)]" />
            )}
            <div className="space-y-0.5">
              <p className="font-medium text-[var(--v2-text-base)]">
                Hasil: <span className="font-mono">{dpiCheck.effectiveDpi} DPI</span> ({dpiCheck.quality})
              </p>
              {dpiCheck.warnings.length > 0 ? (
                <p className="text-[11px] text-[var(--v2-text-muted)]">{dpiCheck.warnings[0]}</p>
              ) : (
                <p className="text-[11px] text-[var(--v2-text-muted)]">Aman untuk ukuran cetak yang dimasukkan.</p>
              )}
            </div>
          </div>
        </div>

        {/* Quick Text Proofread */}
        <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5 space-y-2">
          <label htmlFor="artwork-sample-text" className="block text-xs font-semibold text-[var(--v2-text-base)]">
            Cek cepat teks spanduk / undangan (opsional)
          </label>
          <textarea
            id="artwork-sample-text"
            rows={2}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Tempel teks desain untuk mendeteksi spasi ganda, huruf kapital berlebihan, atau nomor WA kurang digit..."
            className="w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-2 text-base sm:text-xs text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-muted)]"
          />
          {sampleText.trim().length > 0 && (
            textIssues.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[11px] text-[var(--v2-success-fg)]">
                <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
                Teks terlihat rapi, tidak ada masalah umum terdeteksi.
              </p>
            ) : (
              <ul className="space-y-1">
                {textIssues.map((issue) => (
                  <li key={issue.code} className="flex items-start gap-1.5 text-[11px] text-[var(--v2-warning-fg)]">
                    <ShieldAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>
    </StudioModal>
  );
}
