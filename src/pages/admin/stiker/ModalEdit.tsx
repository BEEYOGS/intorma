import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, Trash2, X } from '../../../components/ui/d2-icons';
import { Button } from '../../../components/ui/Button';
import { FormField, Textarea } from '../../../components/ui/Input';
import { fitStickerText } from '../../../lib/sticker/fit-teks';
import type {
  ComputedGridLayout,
  FittedSticker,
  StickerSettings,
} from '../../../lib/sticker/tipe';
import { MiniStiker } from './MiniStiker';
import { LABEL_STRATEGI } from './komponen';

export function ModalEdit({
  fitted,
  grid,
  settings,
  onTutup,
  onSimpan,
  onHapus,
}: {
  fitted: FittedSticker;
  grid: ComputedGridLayout;
  settings: StickerSettings;
  onTutup: () => void;
  onSimpan: (id: string, teks: string) => void;
  onHapus: (id: string) => void;
}) {
  const [draft, setDraft] = useState(fitted.item.editedText);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const idJudul = 'st-edit-judul';

  useEffect(() => {
    setDraft(fitted.item.editedText);
    // Fokus ke kotak teks saat dialog dibuka / berganti stiker.
    const timer = requestAnimationFrame(() => areaRef.current?.focus());
    return () => cancelAnimationFrame(timer);
  }, [fitted.item.id, fitted.item.editedText]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onTutup();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onTutup]);

  const live = useMemo(
    () =>
      fitStickerText(
        { ...fitted.item, editedText: draft },
        settings.fontId,
        settings.baseFontSizePt,
        grid.maxTextWidthMm,
        grid.maxTextHeightMm,
        settings.partnerOnSecondLine,
      ),
    [
      draft,
      fitted.item,
      settings.fontId,
      settings.baseFontSizePt,
      settings.partnerOnSecondLine,
      grid.maxTextWidthMm,
      grid.maxTextHeightMm,
    ],
  );

  const diubah = draft.trim() !== fitted.item.rawText;
  const simpan = () => {
    if (!draft.trim()) return;
    onSimpan(fitted.item.id, draft);
    onTutup();
  };

  return (
    <div
      className="fixed inset-0 z-[78] flex items-center justify-center bg-black/65 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idJudul}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--v2-border-base)] px-4 py-3">
          <div className="min-w-0">
            <h2
              id={idJudul}
              className="text-sm font-semibold text-[var(--v2-text-base)]"
            >
              Edit teks stiker
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
              Stiker #{fitted.item.originalIndex + 1}
              {diubah ? ' · diubah' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            aria-label="Tutup dialog edit"
            className="comfort-target inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-4 py-4">
          <div className="flex min-h-28 items-center justify-center rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3">
            {live.lines.length > 0 ? (
              <MiniStiker
                fitted={live}
                lebarMm={grid.stickerWidthMm}
                tinggiMm={grid.stickerHeightMm}
                settings={settings}
                className="h-auto max-h-32 w-auto max-w-full"
              />
            ) : (
              <span className="text-xs text-[var(--v2-text-muted)]">
                Teks kosong — tidak ada yang dicetak.
              </span>
            )}
          </div>

          <FormField
            id="st-edit-teks"
            label="Teks stiker"
            hint={
              fitted.item.editedText !== fitted.item.rawText
                ? `Teks asli: ${fitted.item.rawText}`
                : 'Baris baru dirapikan otomatis menjadi satu spasi.'
            }
          >
            <Textarea
              ref={areaRef}
              id="st-edit-teks"
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="min-h-20 text-sm"
            />
          </FormField>

          <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            <p className="font-medium text-[var(--v2-text-base)]">
              {LABEL_STRATEGI[live.fitStrategy]}
            </p>
            {live.lines.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {live.lines.map((line, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate">{line.text}</span>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--v2-text-muted)]">
                      {line.fontSizePt} pt · {line.widthMm.toFixed(1)} mm
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1">Tidak ada baris teks.</p>
            )}
            <p className="mt-1.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
              Area aman: {grid.maxTextWidthMm.toFixed(1)} × {grid.maxTextHeightMm.toFixed(1)} mm
            </p>
          </div>

          {live.isWarning && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-3 py-2 text-[11px] leading-relaxed text-[var(--v2-warning-fg)]"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span>{live.warningReason ?? 'Teks perlu dicek agar muat di area aman.'}</span>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-[var(--v2-border-base)] px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDraft(fitted.item.rawText)}
              disabled={draft === fitted.item.rawText}
              className="min-h-11 text-xs"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reset ke teks asli
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onHapus(fitted.item.id);
                onTutup();
              }}
              className="min-h-11 text-xs text-[var(--v2-danger-fg)]"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Hapus stiker
            </Button>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={onTutup}
              className="min-h-11 w-full text-xs sm:w-auto"
            >
              Batal
            </Button>
            <Button
              onClick={simpan}
              disabled={!draft.trim()}
              className="min-h-11 w-full text-xs sm:w-auto"
            >
              Simpan perubahan
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
