import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Palette,
  RotateCcw,
  Type,
} from '../../../components/ui/d2-icons';
import { Button } from '../../../components/ui/Button';
import { FormField, Select } from '../../../components/ui/Input';
import {
  CANVAS_SWATCHES,
  COLOR_THEME_PRESETS,
  FONT_SIZE_PRESETS,
  FONT_STIKER,
  MAX_BASE_FONT_PT,
  MIN_SINGLE_LINE_PT,
  TEXT_SWATCHES,
} from '../../../lib/sticker/tata-letak';
import type {
  ComputedGridLayout,
  FontStikerId,
  PdfCanvasMode,
  StickerSettings,
} from '../../../lib/sticker/tipe';
import { CentangBaris, InputAngka, PemilihWarna } from './kontrol';
import { BarisRingkas, KartuBagian } from './komponen';
import type { StatistikStiker } from './PanelData';

export interface PeringatanStiker {
  id: string;
  index: number;
  text: string;
  reason?: string;
}

interface Props {
  settings: StickerSettings;
  grid: ComputedGridLayout;
  totalStickers: number;
  totalPages: number;
  stats: StatistikStiker;
  peringatan: PeringatanStiker[];
  onSettingsChange: (patch: Partial<StickerSettings>) => void;
  onJumpToSticker: (id: string) => void;
  onResetDefaults: () => void;
}

const OPSI_CANVAS: ReadonlyArray<{ nilai: PdfCanvasMode; label: string }> = [
  { nilai: 'white-canvas', label: 'Canvas putih solid' },
  { nilai: 'canvas-with-outline', label: 'Canvas + garis tepi (outline)' },
  { nilai: 'text-only', label: 'Teks saja (tanpa canvas)' },
];

export function PanelDesain({
  settings,
  grid,
  totalStickers,
  totalPages,
  stats,
  peringatan,
  onSettingsChange,
  onJumpToSticker,
  onResetDefaults,
}: Props) {
  const outlineAktif = settings.pdfCanvasMode === 'canvas-with-outline';
  const canvasAktif = settings.pdfCanvasMode !== 'text-only';

  return (
    <div className="space-y-3">
      <KartuBagian
        ikon={Palette}
        judul="Tema & warna"
        keterangan="Preset tema mengisi warna canvas, teks, dan outline sekaligus."
      >
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Preset tema warna">
          {COLOR_THEME_PRESETS.map((tema) => {
            const aktif =
              tema.canvasColor.toUpperCase() === settings.canvasColor.toUpperCase() &&
              tema.textColor.toUpperCase() === settings.textColor.toUpperCase() &&
              tema.outlineColor.toUpperCase() === settings.outlineColor.toUpperCase();
            return (
              <button
                key={tema.id}
                type="button"
                aria-pressed={aktif}
                onClick={() =>
                  onSettingsChange({
                    canvasColor: tema.canvasColor,
                    textColor: tema.textColor,
                    outlineColor: tema.outlineColor,
                  })
                }
                className={`flex min-h-16 cursor-pointer items-center gap-2.5 rounded-lg border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  aktif
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] hover:border-[var(--v2-border-strong)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-md border-2 text-sm font-semibold"
                  style={{
                    backgroundColor: tema.canvasColor,
                    borderColor: tema.outlineColor,
                    color: tema.textColor,
                  }}
                >
                  Aa
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-[var(--v2-text-base)]">
                    {tema.name}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] text-[var(--v2-text-muted)]">
                    {tema.canvasColor}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <FormField id="st-warna-canvas" label="Warna canvas">
          <PemilihWarna
            id="st-warna-canvas"
            label="Canvas"
            nilai={settings.canvasColor}
            onUbah={(canvasColor) => onSettingsChange({ canvasColor })}
            prasetel={CANVAS_SWATCHES}
          />
        </FormField>

        <FormField id="st-warna-teks" label="Warna teks">
          <PemilihWarna
            id="st-warna-teks"
            label="Teks"
            nilai={settings.textColor}
            onUbah={(textColor) => onSettingsChange({ textColor })}
            prasetel={TEXT_SWATCHES}
          />
        </FormField>
      </KartuBagian>

      <KartuBagian
        ikon={Palette}
        judul="Canvas & garis tepi"
        keterangan="Tentukan bagaimana PDF & SVG menggambar latar stiker."
      >
        <FormField id="st-mode-canvas" label="Mode canvas ekspor">
          <Select
            id="st-mode-canvas"
            value={settings.pdfCanvasMode}
            onChange={(e) =>
              onSettingsChange({ pdfCanvasMode: e.target.value as PdfCanvasMode })
            }
          >
            {OPSI_CANVAS.map((opsi) => (
              <option key={opsi.nilai} value={opsi.nilai}>
                {opsi.label}
              </option>
            ))}
          </Select>
        </FormField>
        <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          {settings.pdfCanvasMode === 'text-only'
            ? 'Hanya teks (kurva) yang digambar; tanpa latar berbentuk stiker. Berguna bila Anda ingin menambahkan bentuk sendiri di CorelDRAW.'
            : settings.pdfCanvasMode === 'canvas-with-outline'
              ? 'Latar stiker solid ditambah garis tepi berwarna dan tebal tertentu, termasuk pada slot kosong bila diaktifkan.'
              : 'Latar stiker solid penuh tanpa garis tepi tambahan, sama seperti hasil cetak standar.'}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_130px]">
          <FormField id="st-warna-outline" label="Warna outline">
            <PemilihWarna
              id="st-warna-outline"
              label="Outline"
              nilai={settings.outlineColor}
              onUbah={(outlineColor) => onSettingsChange({ outlineColor })}
            />
          </FormField>
          <FormField id="st-tebal-outline" label="Tebal (mm)">
            <InputAngka
              id="st-tebal-outline"
              nilai={settings.outlineWidthMm}
              min={0.05}
              max={5}
              disabled={!outlineAktif}
              onUbah={(outlineWidthMm) => onSettingsChange({ outlineWidthMm })}
            />
          </FormField>
        </div>

        <CentangBaris
          label="Latar lembar kontras di pratinjau"
          keterangan="Hanya tampilan layar agar canvas putih terlihat; tidak memengaruhi hasil ekspor."
          checked={settings.showPreviewGuides}
          onChange={(showPreviewGuides) => onSettingsChange({ showPreviewGuides })}
          disabled={!canvasAktif || outlineAktif}
        />
      </KartuBagian>

      <KartuBagian
        ikon={Type}
        judul="Font & penyesuaian teks"
        keterangan="Empat bobot Geist (SIL OFL). Teks menyesuaikan otomatis agar muat di area aman."
      >
        <FormField id="st-font" label="Font">
          <Select
            id="st-font"
            value={settings.fontId}
            onChange={(e) =>
              onSettingsChange({ fontId: e.target.value as FontStikerId })
            }
          >
            {FONT_STIKER.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </FormField>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor="st-ukuran-font"
              className="text-xs font-medium text-[var(--v2-text-muted)]"
            >
              Ukuran font dasar
            </label>
            <span className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--v2-text-base)]">
              {settings.baseFontSizePt.toFixed(2).replace(/\.00$/, '')} pt
            </span>
          </div>
          <input
            id="st-ukuran-font"
            type="range"
            min={MIN_SINGLE_LINE_PT}
            max={MAX_BASE_FONT_PT}
            step={0.25}
            value={settings.baseFontSizePt}
            onChange={(e) =>
              onSettingsChange({ baseFontSizePt: Number(e.target.value) })
            }
            className="h-11 w-full cursor-pointer accent-[var(--v2-bg-accent)]"
          />
          <div className="grid grid-cols-4 gap-1.5">
            {FONT_SIZE_PRESETS.map((pt) => {
              const aktif = settings.baseFontSizePt === pt;
              return (
                <button
                  key={pt}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => onSettingsChange({ baseFontSizePt: pt })}
                  className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                    aktif
                      ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  {String(pt).replace('.', ',')} pt
                </button>
              );
            })}
          </div>
        </div>

        <CentangBaris
          label="Pasangan selalu di baris ke-2"
          keterangan='Nama dengan keterangan pasangan seperti "& Istri", "dan Suami", atau "sekeluarga" dipecah ke baris kedua walau sebenarnya muat satu baris.'
          checked={settings.partnerOnSecondLine}
          onChange={(partnerOnSecondLine) =>
            onSettingsChange({ partnerOnSecondLine })
          }
        />
      </KartuBagian>

      <KartuBagian
        ikon={AlertTriangle}
        judul="Ringkasan & peringatan"
        keterangan={`${totalStickers} stiker · ${totalPages} lembar · ${grid.cols} × ${grid.rows} = ${grid.stickersPerPage} per lembar.`}
      >
        <dl className="rounded-md border border-[var(--v2-border-base)] px-3">
          <BarisRingkas label="Satu baris" nilai={`${stats.singleLine} stiker`} />
          <BarisRingkas label="Dua baris" nilai={`${stats.twoLines} stiker`} />
          <BarisRingkas
            label="Perlu dicek"
            nilai={
              stats.warnings > 0 ? (
                <span className="text-[var(--v2-warning-fg)]">{stats.warnings} stiker</span>
              ) : (
                <span className="text-[var(--v2-success-fg)]">Tidak ada</span>
              )
            }
          />
          <BarisRingkas
            label="Area teks"
            nilai={`${grid.maxTextWidthMm.toFixed(1)} × ${grid.maxTextHeightMm.toFixed(1)} mm`}
          />
        </dl>

        {peringatan.length === 0 ? (
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-success-fg)]"
            />
            Semua nama muat minimal 9,5 pt pada area aman tanpa peringatan.
          </p>
        ) : (
          <div className="space-y-1.5">
            <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
              Pilih peringatan untuk melompat ke stiker tersebut di pratinjau:
            </p>
            <ul className="space-y-1">
              {peringatan.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onJumpToSticker(p.id)}
                    className="flex min-h-11 w-full cursor-pointer items-start gap-2 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2.5 py-2 text-left text-[11px] leading-snug text-[var(--v2-warning-fg)] transition-colors hover:bg-[var(--v2-warning-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]"
                  >
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        #{p.index + 1} · {p.text}
                      </span>
                      {p.reason && (
                        <span className="mt-0.5 block text-[var(--v2-text-muted)]">
                          {p.reason}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {peringatan.length > 8 && (
              <p className="text-[11px] text-[var(--v2-text-muted)]">
                dan {peringatan.length - 8} peringatan lain.
              </p>
            )}
          </div>
        )}
      </KartuBagian>

      <Button
        variant="secondary"
        onClick={onResetDefaults}
        className="min-h-11 w-full text-xs"
      >
        <RotateCcw aria-hidden="true" className="size-4" />
        Kembalikan pengaturan standar
      </Button>
    </div>
  );
}
