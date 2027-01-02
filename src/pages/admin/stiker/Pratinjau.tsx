import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  LayoutGrid,
  Loader2,
  Pencil,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from '../../../components/ui/d2-icons';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Input';
import {
  PT_TO_MM,
  buildStickerShapeSvgPath,
  fontStiker,
  getLineYPositionsMm,
  getStickerPositionForLayout,
} from '../../../lib/sticker/tata-letak';
import type {
  ComputedGridLayout,
  FittedSticker,
  StickerSettings,
} from '../../../lib/sticker/tipe';
import { MiniStiker } from './MiniStiker';
import { LABEL_STRATEGI, kelasAktif } from './komponen';

type Tampilan = 'sheet' | 'cards';
type ModeZoom = 'fit-width' | 'fit-page' | 'manual';
type FilterKartu = 'all' | 'two-lines' | 'warnings';

const PRESET_ZOOM = [0.6, 0.8, 1.0, 1.25, 1.5, 2.0] as const;
const BASE_PX_PER_MM = 2.4;
const n = (v: number) => (Math.round(v * 100) / 100).toString();

export interface ProgresEkspor {
  currentPage: number;
  totalPages: number;
}

interface Props {
  stickers: FittedSticker[];
  grid: ComputedGridLayout;
  currentPage: number;
  totalPages: number;
  settings: StickerSettings;
  showSafeGuides: boolean;
  highlightedStickerId: string | null;
  searchQuery: string;
  searchMatchesCount: number;
  isExporting: boolean;
  exportProgress: ProgresEkspor | null;
  onPageChange: (halaman: number) => void;
  onSearchChange: (q: string) => void;
  onNextMatch: () => void;
  onOpenEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenBulk: () => void;
  onLoadSample: () => void;
  onExportPdf: () => void;
  onExportSvg: () => void;
  onToggleSafeGuides: (nilai: boolean) => void;
}

export function Pratinjau({
  stickers,
  grid,
  currentPage,
  totalPages,
  settings,
  showSafeGuides,
  highlightedStickerId,
  searchQuery,
  searchMatchesCount,
  isExporting,
  exportProgress,
  onPageChange,
  onSearchChange,
  onNextMatch,
  onOpenEdit,
  onDelete,
  onOpenBulk,
  onLoadSample,
  onExportPdf,
  onExportSvg,
  onToggleSafeGuides,
}: Props) {
  const [tampilan, setTampilan] = useState<Tampilan>('sheet');
  const [modeZoom, setModeZoom] = useState<ModeZoom>('fit-width');
  const [zoomManual, setZoomManual] = useState(1.25);
  const [filterKartu, setFilterKartu] = useState<FilterKartu>('all');
  const [ukuranWadah, setUkuranWadah] = useState({ width: 0, height: 0 });
  const [tinggiJendela, setTinggiJendela] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800,
  );
  const wadahRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wadahRef.current;
    if (!el) return;
    const perbarui = () =>
      setUkuranWadah({ width: el.clientWidth, height: el.clientHeight });
    perbarui();
    if (typeof ResizeObserver === 'undefined') return;
    const pengamat = new ResizeObserver(perbarui);
    pengamat.observe(el);
    return () => pengamat.disconnect();
  }, [tampilan, stickers.length > 0]);

  useEffect(() => {
    const onResize = () => setTinggiJendela(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const halamanAman = Math.max(1, Math.min(totalPages, currentPage));
  const perLembar = Math.max(1, grid.stickersPerPage);
  const awalHalaman = (halamanAman - 1) * perLembar;
  const halamanStiker = useMemo(
    () => stickers.slice(awalHalaman, awalHalaman + perLembar),
    [stickers, awalHalaman, perLembar],
  );

  const availWidth = Math.max(160, ukuranWadah.width - 32);
  const availHeight = Math.max(220, Math.min(tinggiJendela * 0.62, 760));
  const skalaPasLebar = Math.max(
    0.2,
    Math.min(4.2, availWidth / grid.sheetWidthMm),
  );
  const skalaPasHalaman = Math.max(
    0.2,
    Math.min(availWidth / grid.sheetWidthMm, availHeight / grid.sheetHeightMm),
  );
  const pxPerMm =
    modeZoom === 'fit-width'
      ? skalaPasLebar
      : modeZoom === 'fit-page'
        ? skalaPasHalaman
        : Math.max(0.2, BASE_PX_PER_MM * zoomManual);
  const lebarSvgPx = Math.round(grid.sheetWidthMm * pxPerMm);
  const tinggiSvgPx = Math.round(grid.sheetHeightMm * pxPerMm);
  const persenZoom = Math.round((pxPerMm / BASE_PX_PER_MM) * 100);

  const nilaiZoomSelect =
    modeZoom === 'fit-width'
      ? 'fit-width'
      : modeZoom === 'fit-page'
        ? 'fit-page'
        : PRESET_ZOOM.find((z) => Math.abs(z - zoomManual) < 0.001) !== undefined
          ? `z:${PRESET_ZOOM.find((z) => Math.abs(z - zoomManual) < 0.001)}`
          : 'manual';

  const sesuaikanZoom = (delta: number) => {
    const sekarang = pxPerMm / BASE_PX_PER_MM;
    const berikut = Math.max(
      0.25,
      Math.min(4, Math.round((sekarang + delta) * 100) / 100),
    );
    setModeZoom('manual');
    setZoomManual(berikut);
  };

  const jumlahSvg = Math.max(1, Math.ceil(stickers.length / perLembar));
  const q = searchQuery.trim().toLowerCase();

  const kartuHalaman = useMemo(
    () =>
      halamanStiker
        .map((s, i) => ({ s, indeks: awalHalaman + i }))
        .filter(({ s }) => {
          if (filterKartu === 'two-lines') return s.lines.length > 1;
          if (filterKartu === 'warnings') return s.isWarning;
          return true;
        })
        .filter(({ s }) => !q || s.item.editedText.toLowerCase().includes(q)),
    [halamanStiker, awalHalaman, filterKartu, q],
  );

  const jumlahDuaBaris = halamanStiker.filter((s) => s.lines.length > 1).length;
  const jumlahPeringatan = halamanStiker.filter((s) => s.isWarning).length;

  if (stickers.length === 0) {
    return (
      <section className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-6 text-center">
        <div className="max-w-md rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 shadow-[var(--v2-elevation-raised)]">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]">
            <FileSpreadsheet aria-hidden="true" className="size-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold tracking-tight text-[var(--v2-text-base)]">
            Studio Stiker &amp; Label
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
            Unggah XLSX/XLS/CSV, tempel daftar nama, atau muat contoh sintetis untuk
            membuat stiker berbagai ukuran, bentuk, dan warna. Semua diproses di
            browser ini.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={onOpenBulk} className="min-h-12 text-xs">
              <ClipboardList aria-hidden="true" className="size-4" />
              Ketik / Tempel Teks
            </Button>
            <Button variant="secondary" onClick={onLoadSample} className="min-h-12 text-xs">
              <Sparkles aria-hidden="true" className="size-4" />
              Muat Contoh Sintetis
            </Button>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            Ingin mengunggah berkas? Buka tab <strong>Data</strong>.
          </p>
        </div>
      </section>
    );
  }

  const adaCanvas = settings.pdfCanvasMode !== 'text-only';
  const adaOutline = settings.pdfCanvasMode === 'canvas-with-outline';
  const jumlahSlot =
    adaCanvas && settings.showEmptyCutLines ? perLembar : halamanStiker.length;
  const latarLembar =
    settings.showPreviewGuides && adaCanvas && !adaOutline ? '#CBD5E1' : '#FFFFFF';
  const bobotFont = fontStiker(settings.fontId).cssWeight;
  const padX = Math.max(0, (grid.stickerWidthMm - grid.maxTextWidthMm) / 2);
  const padY = Math.max(0, (grid.stickerHeightMm - grid.maxTextHeightMm) / 2);
  const labelKolomTampil = showSafeGuides && grid.marginYMm >= 4.5;
  const labelBarisTampil = showSafeGuides && grid.marginXMm >= 4.5;

  return (
    <section className="min-w-0 space-y-3" aria-label="Pratinjau stiker">
      <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 sm:p-4">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Mode tampilan pratinjau"
              className="inline-flex rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-1"
            >
              <button
                type="button"
                aria-pressed={tampilan === 'sheet'}
                onClick={() => setTampilan('sheet')}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  tampilan === 'sheet'
                    ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <ScrollText aria-hidden="true" className="size-3.5" />
                Lembar
              </button>
              <button
                type="button"
                aria-pressed={tampilan === 'cards'}
                onClick={() => setTampilan('cards')}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${
                  tampilan === 'cards'
                    ? 'bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)] ring-1 ring-[var(--v2-border-base)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <LayoutGrid aria-hidden="true" className="size-3.5" />
                Kartu
              </button>
            </div>

            <div className="relative min-w-[180px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--v2-text-muted)]"
              />
              <Input
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onNextMatch();
                  }
                }}
                placeholder="Cari nama… (Enter = cocok berikutnya)"
                aria-label="Cari nama di daftar stiker"
                className="min-h-11 pl-9"
              />
            </div>

            {searchQuery.trim() !== '' && (
              <button
                type="button"
                onClick={onNextMatch}
                disabled={searchMatchesCount === 0}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 text-[11px] font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-focus)] hover:text-[var(--v2-text-base)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {searchMatchesCount > 0
                  ? `${searchMatchesCount} cocok · berikutnya`
                  : 'Tidak ada yang cocok'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <IconButton
                label="Halaman sebelumnya"
                onClick={() => onPageChange(halamanAman - 1)}
                disabled={halamanAman <= 1}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </IconButton>
              <Select
                id="st-halaman"
                aria-label="Pilih halaman"
                value={String(halamanAman)}
                onChange={(e) => onPageChange(Number(e.target.value))}
                className="min-w-[128px] [&>button]:min-h-11"
              >
                {Array.from({ length: totalPages }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>
                    Hal. {i + 1} / {totalPages}
                  </option>
                ))}
              </Select>
              <IconButton
                label="Halaman berikutnya"
                onClick={() => onPageChange(halamanAman + 1)}
                disabled={halamanAman >= totalPages}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </IconButton>
              <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                {halamanStiker.length} stiker
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {tampilan === 'sheet' && (
                <>
                  <IconButton label="Perkecil" onClick={() => sesuaikanZoom(-0.2)}>
                    <ZoomOut aria-hidden="true" className="size-4" />
                  </IconButton>
                  <Select
                    id="st-zoom"
                    aria-label="Mode zoom"
                    value={nilaiZoomSelect}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === 'fit-width' || v === 'fit-page') {
                        setModeZoom(v);
                        return;
                      }
                      if (v === 'manual') return;
                      const z = Number(v.slice(2));
                      if (Number.isFinite(z)) {
                        setModeZoom('manual');
                        setZoomManual(z);
                      }
                    }}
                    className="min-w-[132px] [&>button]:min-h-11"
                  >
                    <option value="fit-width">Pas lebar</option>
                    <option value="fit-page">Pas halaman</option>
                    {nilaiZoomSelect === 'manual' && (
                      <option value="manual">Manual · {persenZoom}%</option>
                    )}
                    {PRESET_ZOOM.map((z) => (
                      <option key={z} value={`z:${z}`}>
                        {Math.round(z * 100)}%
                      </option>
                    ))}
                  </Select>
                  <IconButton label="Perbesar" onClick={() => sesuaikanZoom(0.2)}>
                    <ZoomIn aria-hidden="true" className="size-4" />
                  </IconButton>
                  <span
                    aria-live="polite"
                    className="min-w-[4ch] text-right font-mono text-[11px] text-[var(--v2-text-muted)]"
                  >
                    {persenZoom}%
                  </span>
                </>
              )}
              <button
                type="button"
                aria-pressed={showSafeGuides}
                onClick={() => onToggleSafeGuides(!showSafeGuides)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${kelasAktif(
                  showSafeGuides,
                )}`}
              >
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                Panduan aman
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 lg:hidden">
            <Button
              onClick={onExportPdf}
              disabled={isExporting}
              className="min-h-12 text-xs"
            >
              {isExporting ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : null}
              PDF · {totalPages} lembar
            </Button>
            <Button
              variant="secondary"
              onClick={onExportSvg}
              disabled={isExporting}
              className="min-h-12 text-xs"
            >
              {isExporting ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : null}
              SVG · {jumlahSvg} berkas
            </Button>
          </div>
          {isExporting && exportProgress && (
            <p
              role="status"
              aria-live="polite"
              className="text-[11px] text-[var(--v2-text-muted)] lg:hidden"
            >
              Memproses halaman {exportProgress.currentPage} dari{' '}
              {exportProgress.totalPages}…
            </p>
          )}
        </div>
      </div>

      {tampilan === 'sheet' ? (
        <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 sm:p-4">
          <div
            ref={wadahRef}
            className="max-h-[72vh] overflow-auto rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 sm:p-4"
          >
            <div className="flex min-w-0">
              <div
                className="mx-auto shrink-0 overflow-hidden rounded-[2px] shadow-[var(--v2-elevation-floating)] ring-1 ring-black/10"
                style={{ width: lebarSvgPx, height: tinggiSvgPx }}
              >
                <svg
                  viewBox={`0 0 ${n(grid.sheetWidthMm)} ${n(grid.sheetHeightMm)}`}
                  width={lebarSvgPx}
                  height={tinggiSvgPx}
                  role="img"
                  aria-label={`Pratinjau lembar ${halamanAman} dari ${totalPages}: ${grid.cols} kolom × ${grid.rows} baris, ${halamanStiker.length} stiker`}
                  style={{ display: 'block' }}
                >
                  <rect
                    x={0}
                    y={0}
                    width={grid.sheetWidthMm}
                    height={grid.sheetHeightMm}
                    fill={latarLembar}
                  />

                  {Array.from({ length: jumlahSlot }, (_, slot) => {
                    const pos = getStickerPositionForLayout(slot, grid);
                    const fitted = halamanStiker[slot];
                    const adaTeks = Boolean(
                      fitted && fitted.lines.some((l) => l.text.length > 0),
                    );
                    if (!adaCanvas && !adaTeks) return null;

                    const shapePath = buildStickerShapeSvgPath(
                      pos.xMm,
                      pos.yMm,
                      grid.stickerWidthMm,
                      grid.stickerHeightMm,
                      settings.shape,
                      settings.cornerRadiusMm,
                    );
                    const yPosisi = fitted
                      ? getLineYPositionsMm(
                          pos.yMm,
                          fitted.lines.map((l) => l.fontSizePt),
                          grid.stickerHeightMm,
                        )
                      : [];
                    const disorot = Boolean(
                      fitted && highlightedStickerId === fitted.item.id,
                    );
                    const diubah = Boolean(
                      fitted &&
                        fitted.item.editedText !== fitted.item.rawText,
                    );
                    const interaktif = fitted
                      ? {
                          role: 'button' as const,
                          tabIndex: 0,
                          onClick: () => onOpenEdit(fitted.item.id),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onOpenEdit(fitted.item.id);
                            }
                          },
                          'aria-label': `Edit teks stiker ${awalHalaman + slot + 1}: ${
                            fitted.lines.map((l) => l.text).join(' ') || '(kosong)'
                          }`,
                          style: { cursor: 'pointer' as const },
                        }
                      : {};

                    return (
                      <g key={fitted?.item.id ?? `slot-${slot}`} {...interaktif}>
                        {adaCanvas && (
                          <path
                            d={shapePath}
                            fill={settings.canvasColor}
                            stroke={
                              adaOutline
                                ? settings.outlineColor
                                : 'rgba(113,113,122,0.28)'
                            }
                            strokeWidth={
                              adaOutline
                                ? Math.max(0.05, settings.outlineWidthMm)
                                : 0.15
                            }
                          />
                        )}
                        {!adaCanvas && (
                          <path
                            d={shapePath}
                            fill="none"
                            stroke="rgba(113,113,122,0.4)"
                            strokeWidth={0.18}
                            strokeDasharray="1 1"
                          />
                        )}

                        {showSafeGuides && (
                          <rect
                            x={pos.xMm + padX}
                            y={pos.yMm + padY}
                            width={grid.maxTextWidthMm}
                            height={grid.maxTextHeightMm}
                            fill="none"
                            stroke="var(--v2-info-fg)"
                            strokeWidth={0.22}
                            strokeDasharray="1 1"
                          />
                        )}

                        {diubah && (
                          <rect
                            x={pos.xMm - 0.45}
                            y={pos.yMm - 0.45}
                            width={grid.stickerWidthMm + 0.9}
                            height={grid.stickerHeightMm + 0.9}
                            rx={1.2}
                            fill="none"
                            stroke="var(--v2-success-fg)"
                            strokeWidth={0.32}
                          />
                        )}
                        {fitted?.isWarning && (
                          <rect
                            x={pos.xMm - 0.45}
                            y={pos.yMm - 0.45}
                            width={grid.stickerWidthMm + 0.9}
                            height={grid.stickerHeightMm + 0.9}
                            rx={1.2}
                            fill="none"
                            stroke="var(--star)"
                            strokeWidth={0.4}
                          />
                        )}
                        {disorot && (
                          <rect
                            x={pos.xMm - 0.9}
                            y={pos.yMm - 0.9}
                            width={grid.stickerWidthMm + 1.8}
                            height={grid.stickerHeightMm + 1.8}
                            rx={1.6}
                            fill="none"
                            stroke="var(--v2-text-accent)"
                            strokeWidth={0.7}
                          />
                        )}

                        {fitted?.lines.map((line, i) => (
                          <text
                            key={`${i}-${line.text}`}
                            x={pos.xMm + grid.stickerWidthMm / 2}
                            y={yPosisi[i] ?? pos.yMm + grid.stickerHeightMm / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={line.fontSizePt * PT_TO_MM}
                            fontFamily='"Geist", ui-sans-serif, system-ui, sans-serif'
                            fontWeight={bobotFont}
                            fill={settings.textColor}
                            style={{ pointerEvents: 'none' }}
                          >
                            {line.text}
                          </text>
                        ))}
                      </g>
                    );
                  })}

                  {Array.from({ length: grid.cols }, (_, kolom) =>
                    labelKolomTampil ? (
                      <text
                        key={`kolom-${kolom}`}
                        x={
                          grid.marginXMm +
                          kolom * (grid.stickerWidthMm + grid.gapMm) +
                          grid.stickerWidthMm / 2
                        }
                        y={Math.max(3, grid.marginYMm - 2.2)}
                        textAnchor="middle"
                        fontSize={3}
                        fontWeight={600}
                        fontFamily='"Geist", ui-sans-serif, system-ui, sans-serif'
                        fill="#64748b"
                      >
                        K{kolom + 1}
                      </text>
                    ) : null,
                  )}
                  {Array.from({ length: grid.rows }, (_, baris) =>
                    labelBarisTampil ? (
                      <text
                        key={`baris-${baris}`}
                        x={Math.max(2, grid.marginXMm - 2.2)}
                        y={
                          grid.marginYMm +
                          baris * (grid.stickerHeightMm + grid.gapMm) +
                          grid.stickerHeightMm / 2
                        }
                        textAnchor="end"
                        dominantBaseline="central"
                        fontSize={3}
                        fontWeight={600}
                        fontFamily='"Geist", ui-sans-serif, system-ui, sans-serif'
                        fill="#64748b"
                      >
                        B{baris + 1}
                      </text>
                    ) : null,
                  )}
                </svg>
              </div>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--v2-text-muted)]">
            <p>
              Lembar {keSatuanTeks(grid.sheetWidthMm / 10)} ×{' '}
              {keSatuanTeks(grid.sheetHeightMm / 10)} cm · {grid.cols} × {grid.rows} ={' '}
              {grid.stickersPerPage} stiker/lembar · geser untuk menjelajah
            </p>
            <p className="hidden sm:block">Klik stiker di lembar untuk mengedit teksnya.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter kartu">
            {(
              [
                { id: 'all', label: `Semua (${halamanStiker.length})` },
                { id: 'two-lines', label: `2 baris (${jumlahDuaBaris})` },
                { id: 'warnings', label: `Peringatan (${jumlahPeringatan})` },
              ] as ReadonlyArray<{ id: FilterKartu; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filterKartu === f.id}
                onClick={() => setFilterKartu(f.id)}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] ${kelasAktif(
                  filterKartu === f.id,
                )}`}
              >
                {f.label}
              </button>
            ))}
            {filterKartu !== 'all' && (
              <span className="text-[11px] text-[var(--v2-text-muted)]">
                menampilkan {kartuHalaman.length} dari {halamanStiker.length} kartu di halaman ini
              </span>
            )}
          </div>

          {kartuHalaman.length === 0 ? (
            <p className="rounded-md border border-dashed border-[var(--v2-border-base)] px-4 py-8 text-center text-xs text-[var(--v2-text-muted)]">
              {q
                ? 'Tidak ada kartu yang cocok dengan pencarian di halaman ini. Tekan Enter untuk melompat ke halaman kecocokan.'
                : 'Tidak ada kartu yang sesuai filter di halaman ini.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {kartuHalaman.map(({ s: fitted, indeks }) => {
                const disorot = highlightedStickerId === fitted.item.id;
                const diubah = fitted.item.editedText !== fitted.item.rawText;
                const minPt =
                  fitted.lines.length > 0
                    ? Math.min(...fitted.lines.map((l) => l.fontSizePt))
                    : 0;
                return (
                  <article
                    key={fitted.item.id}
                    className={`flex min-w-0 flex-col rounded-lg border bg-[var(--v2-bg-base)] p-3 ${
                      disorot
                        ? 'border-[var(--v2-border-focus)] ring-2 ring-[var(--v2-border-focus)]/30'
                        : 'border-[var(--v2-border-base)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                        #{indeks + 1}
                      </span>
                      <span className="flex flex-wrap items-center justify-end gap-1">
                        {diubah && (
                          <span className="rounded-full border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--v2-success-fg)]">
                            Diubah
                          </span>
                        )}
                        {fitted.isWarning && (
                          <span className="rounded-full border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--v2-warning-fg)]">
                            Perlu cek
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="mt-2 flex min-h-24 items-center justify-center rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-2">
                      <MiniStiker
                        fitted={fitted}
                        lebarMm={grid.stickerWidthMm}
                        tinggiMm={grid.stickerHeightMm}
                        settings={settings}
                        className="h-auto max-h-24 w-auto max-w-full"
                      />
                    </div>

                    <p className="mt-2 line-clamp-2 min-h-8 break-words text-xs font-medium text-[var(--v2-text-base)]">
                      {fitted.lines.map((l) => l.text).join(' / ') || '(kosong)'}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--v2-text-muted)]">
                      {LABEL_STRATEGI[fitted.fitStrategy]}
                      {fitted.lines.length > 0 ? ` · ${minPt} pt` : ''}
                    </p>
                    {fitted.isWarning && fitted.warningReason && (
                      <p className="mt-1 text-[10px] leading-relaxed text-[var(--v2-warning-fg)]">
                        {fitted.warningReason}
                      </p>
                    )}

                    <div className="mt-2.5 flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenEdit(fitted.item.id)}
                        className="min-h-11 flex-1 text-xs"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        Edit teks
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(fitted.item.id)}
                        aria-label={`Hapus stiker ${indeks + 1}`}
                        className="min-h-11 text-xs text-[var(--v2-danger-fg)]"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                        Hapus
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function keSatuanTeks(cm: number): string {
  return String(Math.round(cm * 10) / 10).replace('.', ',');
}
