import React from 'react';
import { PT_TO_MM, buildStickerShapeSvgPath, getLineYPositionsMm } from '../../../lib/sticker/tata-letak';
import { fontStiker } from '../../../lib/sticker/tata-letak';
import type { FittedSticker, StickerSettings } from '../../../lib/sticker/tipe';

const n = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * Pratinjau satu stiker (SVG) untuk tampilan kartu & modal edit.
 * Memakai jalur bentuk dan posisi baris yang sama dengan PDF/SVG ekspor.
 */
export function MiniStiker({
  fitted,
  lebarMm,
  tinggiMm,
  settings,
  className = 'h-auto w-full',
}: {
  fitted: FittedSticker;
  lebarMm: number;
  tinggiMm: number;
  settings: StickerSettings;
  className?: string;
}) {
  const shapePath = buildStickerShapeSvgPath(
    0,
    0,
    lebarMm,
    tinggiMm,
    settings.shape,
    settings.cornerRadiusMm,
  );
  const mode = settings.pdfCanvasMode;
  const adaCanvas = mode !== 'text-only';
  const yPositions = getLineYPositionsMm(
    0,
    fitted.lines.map((l) => l.fontSizePt),
    tinggiMm,
  );
  const bobot = fontStiker(settings.fontId).cssWeight;

  return (
    <svg
      viewBox={`0 0 ${n(lebarMm)} ${n(tinggiMm)}`}
      role="img"
      aria-label={`Pratinjau: ${fitted.item.editedText || '(kosong)'}`}
      className={className}
    >
      {adaCanvas && (
        <path
          d={shapePath}
          fill={settings.canvasColor}
          stroke={mode === 'canvas-with-outline' ? settings.outlineColor : 'rgba(113,113,122,0.35)'}
          strokeWidth={mode === 'canvas-with-outline' ? Math.max(0.05, settings.outlineWidthMm) : 0.25}
        />
      )}
      {!adaCanvas && (
        <path
          d={shapePath}
          fill="none"
          stroke="rgba(113,113,122,0.45)"
          strokeWidth={0.25}
          strokeDasharray="1 1"
        />
      )}
      {fitted.lines.map((line, i) => (
        <text
          key={`${i}-${line.text}`}
          x={lebarMm / 2}
          y={yPositions[i] ?? tinggiMm / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={line.fontSizePt * PT_TO_MM}
          fontFamily="Geist, ui-sans-serif, system-ui, sans-serif"
          fontWeight={bobot}
          fill={settings.textColor}
        >
          {line.text}
        </text>
      ))}
    </svg>
  );
}
