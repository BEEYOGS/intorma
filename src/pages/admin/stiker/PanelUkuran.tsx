import React from 'react';
import { Grid3X3, Ruler, Shapes } from '../../../components/ui/d2-icons';
import { FormField, Select } from '../../../components/ui/Input';
import { MEDIA_PRESETS, STICKER_PRESETS } from '../../../lib/sticker/tata-letak';
import type {
  ComputedGridLayout,
  LayoutConfig,
  StickerSettings,
} from '../../../lib/sticker/tipe';
import { MEDIA_LAMA_TAMBAHAN, PRESET_LAMA, dariSatuan, keSatuan } from './awal';
import { CentangBaris, InputAngka, PilihanSegmen } from './kontrol';
import { KartuBagian, OPSI_BENTUK, ShapeGlyph } from './komponen';

interface Props {
  settings: StickerSettings;
  grid: ComputedGridLayout;
  unit: 'cm' | 'mm';
  onUnitChange: (unit: 'cm' | 'mm') => void;
  onLayoutChange: (patch: Partial<LayoutConfig>) => void;
  onSettingsChange: (patch: Partial<StickerSettings>) => void;
}

export function PanelUkuran({
  settings,
  grid,
  unit,
  onUnitChange,
  onLayoutChange,
  onSettingsChange,
}: Props) {
  const { layout } = settings;

  const pilihMedia = (id: string) => {
    if (id === 'custom') {
      onLayoutChange({ mediaPresetId: 'custom' });
      return;
    }
    const ditemukan =
      MEDIA_PRESETS.find((p) => p.id === id) ??
      MEDIA_LAMA_TAMBAHAN.find((p) => p.id === id);
    if (!ditemukan) return;
    onLayoutChange({
      mediaPresetId: ditemukan.id,
      mediaWidthMm: ditemukan.widthMm,
      mediaHeightMm: ditemukan.heightMm,
    });
  };

  const pilihStiker = (nilai: string) => {
    if (nilai.startsWith('lama:')) {
      const id = nilai.slice('lama:'.length);
      const lama = PRESET_LAMA.find((p) => p.id === id);
      if (!lama) return;
      onLayoutChange({
        stickerPresetId: 'custom',
        stickerWidthMm: lama.lebarMm,
        stickerHeightMm: lama.tinggiMm,
        gapMm: lama.jarakMm,
        paddingXMm: lama.paddingX,
        paddingYMm: lama.paddingY,
      });
      return;
    }
    const preset = STICKER_PRESETS.find((p) => p.id === nilai);
    if (!preset) return;
    if (nilai === 'custom') {
      onLayoutChange({ stickerPresetId: 'custom' });
      return;
    }
    onLayoutChange({
      stickerPresetId: preset.id,
      stickerWidthMm: preset.widthMm,
      stickerHeightMm: preset.heightMm,
    });
    if (preset.defaultShape) onSettingsChange({ shape: preset.defaultShape });
  };

  const radiusAktif = settings.shape === 'rounded' || settings.shape === 'chamfer';

  const nilaiTampil = (mm: number) => keSatuan(mm, unit);

  return (
    <div className="space-y-3">
      <KartuBagian
        ikon={Ruler}
        judul="Lembar & media"
        keterangan="Ukuran kertas, orientasi, dan satuan panjang."
        aksi={
          <div className="w-[104px]">
            <PilihanSegmen
              label="Satuan panjang"
              nilai={unit}
              opsi={[
                { nilai: 'cm', label: 'cm' },
                { nilai: 'mm', label: 'mm' },
              ]}
              onUbah={onUnitChange}
            />
          </div>
        }
      >
        <FormField id="st-media" label="Preset kertas">
          <Select
            id="st-media"
            value={layout.mediaPresetId}
            onChange={(e) => pilihMedia(e.target.value)}
          >
            {MEDIA_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {MEDIA_LAMA_TAMBAHAN.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </FormField>

        <div>
          <p className="mb-1.5 text-xs font-medium text-[var(--v2-text-muted)]">Orientasi</p>
          <PilihanSegmen
            label="Orientasi lembar"
            nilai={layout.orientation}
            opsi={[
              { nilai: 'portrait', label: 'Potret' },
              { nilai: 'landscape', label: 'Lanskap' },
            ]}
            onUbah={(orientation) => onLayoutChange({ orientation })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <FormField id="st-media-w" label={`Lebar kertas (${unit})`}>
            <InputAngka
              id="st-media-w"
              nilai={nilaiTampil(layout.mediaWidthMm)}
              min={dariSatuan(2, unit)}
              max={dariSatuan(500, unit)}
              onUbah={(v) =>
                onLayoutChange({
                  mediaWidthMm: dariSatuan(v, unit),
                  mediaPresetId: 'custom',
                })
              }
            />
          </FormField>
          <FormField id="st-media-h" label={`Tinggi kertas (${unit})`}>
            <InputAngka
              id="st-media-h"
              nilai={nilaiTampil(layout.mediaHeightMm)}
              min={dariSatuan(2, unit)}
              max={dariSatuan(500, unit)}
              onUbah={(v) =>
                onLayoutChange({
                  mediaHeightMm: dariSatuan(v, unit),
                  mediaPresetId: 'custom',
                })
              }
            />
          </FormField>
        </div>

        <p className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-3 py-2 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          Lembar efektif{' '}
          <strong className="text-[var(--v2-text-base)]">
            {keSatuan(grid.sheetWidthMm, unit)} × {keSatuan(grid.sheetHeightMm, unit)} {unit}
          </strong>{' '}
          (mengikuti orientasi).
        </p>
      </KartuBagian>

      <KartuBagian
        ikon={Grid3X3}
        judul="Ukuran stiker & grid"
        keterangan="Ukuran stiker, jarak, dan jumlah per lembar."
      >
        <FormField id="st-stiker-preset" label="Preset stiker">
          <Select
            id="st-stiker-preset"
            value={layout.stickerPresetId}
            onChange={(e) => pilihStiker(e.target.value)}
          >
            {STICKER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {PRESET_LAMA.map((p) => (
              <option key={p.id} value={`lama:${p.id}`}>
                Lama · {p.label}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid grid-cols-2 gap-2.5">
          <FormField id="st-stiker-w" label={`Lebar stiker (${unit})`}>
            <InputAngka
              id="st-stiker-w"
              nilai={nilaiTampil(layout.stickerWidthMm)}
              min={dariSatuan(10, unit)}
              max={dariSatuan(1000, unit)}
              onUbah={(v) =>
                onLayoutChange({
                  stickerWidthMm: dariSatuan(v, unit),
                  stickerPresetId: 'custom',
                })
              }
            />
          </FormField>
          <FormField id="st-stiker-h" label={`Tinggi stiker (${unit})`}>
            <InputAngka
              id="st-stiker-h"
              nilai={nilaiTampil(layout.stickerHeightMm)}
              min={dariSatuan(10, unit)}
              max={dariSatuan(1000, unit)}
              onUbah={(v) =>
                onLayoutChange({
                  stickerHeightMm: dariSatuan(v, unit),
                  stickerPresetId: 'custom',
                })
              }
            />
          </FormField>
          <FormField id="st-gap" label={`Jarak antar stiker (${unit})`}>
            <InputAngka
              id="st-gap"
              nilai={nilaiTampil(layout.gapMm)}
              min={0}
              max={dariSatuan(100, unit)}
              onUbah={(v) => onLayoutChange({ gapMm: dariSatuan(v, unit) })}
            />
          </FormField>
          <FormField id="st-margin" label={`Margin minimum (${unit})`}>
            <InputAngka
              id="st-margin"
              nilai={nilaiTampil(layout.minMarginMm)}
              min={0}
              max={dariSatuan(100, unit)}
              onUbah={(v) => onLayoutChange({ minMarginMm: dariSatuan(v, unit) })}
            />
          </FormField>
          <FormField id="st-padx" label={`Padding kiri-kanan (${unit})`}>
            <InputAngka
              id="st-padx"
              nilai={nilaiTampil(layout.paddingXMm)}
              min={0}
              max={dariSatuan(100, unit)}
              onUbah={(v) => onLayoutChange({ paddingXMm: dariSatuan(v, unit) })}
            />
          </FormField>
          <FormField id="st-pady" label={`Padding atas-bawah (${unit})`}>
            <InputAngka
              id="st-pady"
              nilai={nilaiTampil(layout.paddingYMm)}
              min={0}
              max={dariSatuan(100, unit)}
              onUbah={(v) => onLayoutChange({ paddingYMm: dariSatuan(v, unit) })}
            />
          </FormField>
        </div>

        <CentangBaris
          label="Hitung grid otomatis"
          keterangan={`Maksimal ${grid.cols} kolom × ${grid.rows} baris memakai margin minimum.`}
          checked={layout.autoGrid}
          onChange={(checked) =>
            onLayoutChange(
              checked
                ? { autoGrid: true }
                : { autoGrid: false, customCols: grid.cols, customRows: grid.rows },
            )
          }
        />

        {!layout.autoGrid && (
          <div className="grid grid-cols-2 gap-2.5">
            <FormField id="st-cols" label="Kolom (custom)">
              <InputAngka
                id="st-cols"
                bulat
                nilai={layout.customCols}
                min={1}
                max={200}
                onUbah={(v) => onLayoutChange({ customCols: v })}
              />
            </FormField>
            <FormField id="st-rows" label="Baris (custom)">
              <InputAngka
                id="st-rows"
                bulat
                nilai={layout.customRows}
                min={1}
                max={200}
                onUbah={(v) => onLayoutChange({ customRows: v })}
              />
            </FormField>
          </div>
        )}

        <p className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-3 py-2 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          Grid{' '}
          <strong className="text-[var(--v2-text-base)]">
            {grid.cols} × {grid.rows} = {grid.stickersPerPage} stiker/lembar
          </strong>{' '}
          · margin {keSatuan(grid.marginXMm, unit)} / {keSatuan(grid.marginYMm, unit)} {unit} ·
          area teks {grid.maxTextWidthMm.toFixed(1)} × {grid.maxTextHeightMm.toFixed(1)} mm.
        </p>
      </KartuBagian>

      <KartuBagian
        ikon={Shapes}
        judul="Bentuk & potongan"
        keterangan="Lima bentuk stiker dengan jalur yang sama untuk pratinjau dan ekspor."
      >
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Bentuk stiker">
          {OPSI_BENTUK.map((opsi) => {
            const aktif = settings.shape === opsi.id;
            return (
              <button
                key={opsi.id}
                type="button"
                aria-pressed={aktif}
                onClick={() => onSettingsChange({ shape: opsi.id })}
                className={`flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  aktif
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <ShapeGlyph shape={opsi.id} />
                <span className="leading-none">{opsi.label}</span>
              </button>
            );
          })}
        </div>

        <FormField
          id="st-radius"
          label={settings.shape === 'chamfer' ? 'Potongan sudut (mm)' : 'Radius sudut (mm)'}
          hint={
            radiusAktif
              ? settings.shape === 'chamfer'
                ? 'Sudut dipotong diagonal; dibatasi sepertiga sisi.'
                : 'Dibatasi setengah sisi terpendek agar bentuk tetap sah.'
              : 'Bentuk ini tidak memakai radius.'
          }
        >
          <InputAngka
            id="st-radius"
            nilai={settings.cornerRadiusMm}
            min={0}
            max={60}
            disabled={!radiusAktif}
            onUbah={(v) => onSettingsChange({ cornerRadiusMm: v })}
          />
        </FormField>

        <CentangBaris
          label="Gambar slot kosong"
          keterangan="Canvas juga digambar pada slot kosong di halaman terakhir (saat mode canvas aktif)."
          checked={settings.showEmptyCutLines}
          onChange={(showEmptyCutLines) => onSettingsChange({ showEmptyCutLines })}
          disabled={settings.pdfCanvasMode === 'text-only'}
        />
      </KartuBagian>
    </div>
  );
}
