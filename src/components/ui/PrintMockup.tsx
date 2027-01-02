import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Camera, FlipHorizontal2, ImageIcon, Move, RotateCcw, Upload, X } from './d2-icons';
import type { QuoteSelection, Service } from '../../lib/types';
import { parseBreakdown } from '../../lib/pricing';
import {
  DEFAULT_ART_PLACEMENT,
  MOCKUP_ANIMATIONS,
  MOCKUP_EASES,
  MOCKUP_FINISHES,
  MOCKUP_SCENES,
  MOCKUP_SPEEDS,
  artPlacementTransform,
  artworkCheck,
  formatCm,
  layoutMockup,
  mockupProfileFor,
  normalizeArtPlacement,
  nudgeArtPlacement,
  SHIRT_COLOR_HEX,
  shirtLayout,
  shirtPrintAreaCm,
  type ArtPlacement,
  type MockupAnim,
  type MockupEase,
  type MockupFinish,
  type MockupScene,
  type ShirtView,
} from '../../lib/mockup';
import type { Mockup3DHandle } from './Mockup3D';
import { Select } from './Input';

// Pratinjau 3D dimuat saat dibutuhkan agar three.js tidak membebani halaman awal.
const Mockup3D = lazy(() => import('./Mockup3D').then((m) => ({ default: m.Mockup3D })));

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

interface PrintMockupProps {
  service: Service;
  qty: number;
  selected: QuoteSelection;
  /** Ukuran dari kalkulator (layanan area). Jika tidak ada, panel memakai ukuran sendiri. */
  size?: { widthCm: number; heightCm: number };
  /** Ubah opsi kalkulator langsung dari panel, mis. orientasi ID card. */
  onOptionChange?: (groupCode: string, optionCode: string) => void;
}

interface Artwork {
  url: string;
  name: string;
  pxW: number;
  pxH: number;
}

const PRODUCT = '[data-product]';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const SCENE_STYLE: Record<MockupScene, string> = {
  dinding: 'linear-gradient(to bottom, #ececec 0%, #dedede 78%, #c6c6c6 78%, #b9b9b9 100%)',
  meja: 'linear-gradient(to bottom, #f5f5f5 0%, #ededed 60%, #8c8c8c 60%, #6d6d6d 100%)',
  polos: '#f4f4f5',
};

const EYELET_MAX = 40;

function selectedValues(selected: QuoteSelection, code: string): string[] {
  const raw = selected[code];
  if (Array.isArray(raw)) return raw;
  return raw ? [raw] : [];
}

/** Jumlah pcs per ukuran kaos dari grup rincian (kosong jika layanan tidak punya grup itu). */
function shirtBreakdown(service: Service, selected: QuoteSelection): Record<string, number> {
  const group = service.option_groups.find((g) => g.select_type === 'breakdown');
  if (!group) return {};
  const parsed = parseBreakdown(group, selectedValues(selected, group.code));
  return typeof parsed === 'string' ? {} : parsed;
}

/** Ukuran dengan jumlah pcs terbanyak, dipakai untuk skala tampilan kaos. */
function dominantSize(counts: Record<string, number>): string {
  let best = 'm';
  let bestN = 0;
  for (const [code, n] of Object.entries(counts)) {
    if (n > bestN) {
      best = code;
      bestN = n;
    }
  }
  return best;
}

/** Posisi mata ayam (persen) di satu sisi, merata dari kiri ke kanan. */
function evenPositions(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [50];
  return Array.from({ length: count }, (_, i) => 6 + (88 * i) / (count - 1));
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCED_QUERY).matches;
}

function addEntrance(tl: gsap.core.Timeline, anim: MockupAnim, ease: string) {
  switch (anim) {
    case 'jatuh':
      tl.fromTo(
        PRODUCT,
        { yPercent: -260, rotate: -3, opacity: 0 },
        { yPercent: 0, rotate: 0, opacity: 1, duration: 1.1, ease },
        0,
      );
      break;
    case 'gulung':
      tl.fromTo(
        PRODUCT,
        { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0.4 },
        { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 1.3, ease },
        0,
      );
      break;
    case 'zoom':
      tl.fromTo(
        PRODUCT,
        { scale: 0.25, opacity: 0 },
        { scale: 1, opacity: 1, duration: 1, ease },
        0,
      );
      break;
    case 'putar':
      tl.fromTo(
        PRODUCT,
        { rotationY: -100, transformPerspective: 900, opacity: 0 },
        { rotationY: 0, opacity: 1, duration: 1.3, ease },
        0,
      );
      break;
    case 'diam':
      break;
  }
}

const FINISH_SHEEN: Record<MockupFinish, string> = {
  matte: 'none',
  satin:
    'linear-gradient(115deg, rgba(255,255,255,0) 24%, rgba(255,255,255,0.16) 38%, rgba(255,255,255,0) 52%, rgba(255,255,255,0.08) 68%, rgba(255,255,255,0) 78%)',
  glossy:
    'linear-gradient(115deg, rgba(255,255,255,0) 18%, rgba(255,255,255,0.3) 33%, rgba(255,255,255,0) 48%, rgba(255,255,255,0.18) 64%, rgba(255,255,255,0.04) 72%, rgba(255,255,255,0) 84%)',
};

interface ArtFaceProps {
  artwork: Artwork | null;
  placement: ArtPlacement;
  finish: MockupFinish;
  guides: boolean;
  /** Hanya sisi yang punya sablon yang bisa digeser. */
  interactive: boolean;
  onPlacementChange?: (next: ArtPlacement) => void;
}

function ArtFace({
  artwork,
  placement,
  finish,
  guides,
  interactive,
  onPlacementChange,
}: ArtFaceProps) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    base: ArtPlacement;
    w: number;
    h: number;
  } | null>(null);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!artwork || !interactive || !onPlacementChange) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      base: placement,
      w: rect.width,
      h: rect.height,
    };
    setDragging(true);
    event.preventDefault();
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId || !onPlacementChange) return;
    const dx = ((event.clientX - drag.startX) / drag.w) * 100;
    const dy = ((event.clientY - drag.startY) / drag.h) * 100;
    onPlacementChange(nudgeArtPlacement(drag.base, dx, dy));
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.id !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }

  if (artwork) {
    return (
      <div
        className={`group relative h-full w-full touch-none overflow-hidden select-none ${
          interactive ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <img
          src={artwork.url}
          alt={`Desain: ${artwork.name}`}
          draggable={false}
          className="pointer-events-none h-full w-full select-none will-change-transform"
          style={{
            objectFit: placement.fit,
            objectPosition: 'center',
            transform: artPlacementTransform(placement),
          }}
        />
        {finish !== 'matte' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 mix-blend-soft-light"
            style={{ background: FINISH_SHEEN[finish] }}
          />
        )}
        {guides && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5%] rounded-[1px] border border-dashed border-[var(--v2-border-focus)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-full w-px bg-[var(--v2-bg-layer-02)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-1/2 h-px w-full bg-[var(--v2-bg-layer-02)]"
            />
            <span className="pointer-events-none absolute left-[5%] top-[5%] rounded-sm border border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] px-1 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-wider text-[var(--v2-text-base)]">
              Area aman
            </span>
          </>
        )}
        {interactive && (
          <span className="pointer-events-none absolute bottom-1 right-1 inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
            <Move className="size-2.5" aria-hidden />
            Geser
          </span>
        )}
      </div>
    );
  }
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-1 text-center"
      style={{ background: 'linear-gradient(135deg, #3f3f46 0%, #18181b 60%, #27272a 100%)' }}
    >
      <ImageIcon className="size-5 text-zinc-300/70" aria-hidden />
      <span className="px-2 text-[11px] font-medium tracking-wide text-zinc-200/80">Desain Anda</span>
    </div>
  );
}

function DimensionLines({ widthLabel, heightLabel }: { widthLabel: string; heightLabel: string }) {
  return (
    <>
      <div
        data-dim="w"
        className="pointer-events-none absolute -top-3.5 left-0 right-0 h-3"
        style={{ transformOrigin: 'left center' }}
      >
        <div className="absolute inset-x-0 top-1/2 h-px bg-zinc-800" />
        <div className="absolute left-0 top-0 h-3 w-px bg-zinc-800" />
        <div className="absolute right-0 top-0 h-3 w-px bg-zinc-800" />
        <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white">
          {widthLabel} cm
        </span>
      </div>
      <div
        data-dim="h"
        className="pointer-events-none absolute -right-3.5 bottom-0 top-0 w-3"
        style={{ transformOrigin: 'center top' }}
      >
        <div className="absolute inset-y-0 left-1/2 w-px bg-zinc-800" />
        <div className="absolute left-0 top-0 h-px w-3 bg-zinc-800" />
        <div className="absolute bottom-0 left-0 h-px w-3 bg-zinc-800" />
        <span className="absolute right-full top-1/2 mr-2 -translate-y-1/2 whitespace-nowrap rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white">
          {heightLabel} cm
        </span>
      </div>
    </>
  );
}

export function PrintMockup({ service, qty, selected, size, onOptionChange }: PrintMockupProps) {
  const profile = mockupProfileFor(service.id);
  const usesCalcSize = Boolean(size);

  // Kaos: warna, jenis, rincian ukuran, dan titik sablon dari pilihan kalkulator.
  const counts = shirtBreakdown(service, selected);
  const shirtSize = dominantSize(counts);
  const shirtColor = SHIRT_COLOR_HEX[selectedValues(selected, 'warna')[0] ?? 'putih'] ?? SHIRT_COLOR_HEX.putih;
  const oversized = selectedValues(selected, 'jenis')[0] === 'oversized';
  const titik = selectedValues(selected, 'titik')[0] ?? '1';
  // Orientasi ID card mengikuti pilihan kalkulator; potret menukar sisi CR80.
  const orientation = selectedValues(selected, 'orientasi')[0] === 'potret' ? 'potret' : 'lanskap';
  // Sisi belakang mengikuti opsi "2 sisi" pada kalkulator (kaos: jumlah titik sablon).
  const hasTwoSidedOption = service.option_groups.some((group) =>
    group.options.some((option) => option.code === '2sisi'),
  );
  const supportsBack =
    profile.kind === 'shirt'
      ? titik !== '1'
      : service.option_groups.some(
          (group) =>
            selectedValues(selected, group.code).includes('2sisi') &&
            group.options.some((option) => option.code === '2sisi'),
        );
  // Tampak bisa dilihat bebas; sablon belakang hanya ada jika titik lebih dari 1.
  const [view, setView] = useState<ShirtView>('depan');

  const [anim, setAnim] = useState<MockupAnim>('jatuh');
  const [ease, setEase] = useState<MockupEase>('halus');
  const [speed, setSpeed] = useState<number>(1);
  const [scene, setScene] = useState<MockupScene>('dinding');
  const [showDims, setShowDims] = useState(true);
  const [idle, setIdle] = useState(false);
  const [use3d, setUse3d] = useState(true);
  const [canWebgl] = useState(webglAvailable);
  const show3d = use3d && canWebgl;
  const [playKey, setPlayKey] = useState(0);
  const [ownSize, setOwnSize] = useState(() => ({
    w: String(profile.presets[0][0]),
    h: String(profile.presets[0][1]),
  }));
  // Panel ukuran mengikuti nilai kalkulator (atau ukuran dari pesanan saat diedit) agar sama piksel.
  useEffect(() => {
    if (!size || !(size.widthCm > 0) || !(size.heightCm > 0)) return;
    setOwnSize({ w: String(size.widthCm), h: String(size.heightCm) });
  }, [size?.widthCm, size?.heightCm]);
  // Sistem bolak-balik: karya dan penempatan disimpan terpisah per sisi.
  const [artworks, setArtworks] = useState<Record<ShirtView, Artwork | null>>({ depan: null, belakang: null });
  const [fileError, setFileError] = useState('');
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [placements, setPlacements] = useState<Record<ShirtView, ArtPlacement>>({
    depan: DEFAULT_ART_PLACEMENT,
    belakang: DEFAULT_ART_PLACEMENT,
  });
  const [finish, setFinish] = useState<MockupFinish>('matte');
  const [snapNote, setSnapNote] = useState('');
  const [showFxControls, setShowFxControls] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const speedRef = useRef(speed);
  const mockup3dRef = useRef<Mockup3DHandle>(null);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setStage({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Ukuran yang dipakai untuk menggambar: dari kalkulator atau dari panel sendiri.
  const ownW = Number(ownSize.w.replace(',', '.'));
  const ownH = Number(ownSize.h.replace(',', '.'));
  const ownValid = ownW > 0 && ownH > 0;
  const isIdCard = profile.kind === 'idcard';
  const cardPreset = orientation === 'potret' ? [5.4, 8.6] : [8.6, 5.4];
  const shirtArea = profile.kind === 'shirt' ? shirtPrintAreaCm(shirtSize, view) : null;
  const artOn = view === 'depan' || supportsBack;
  const drawW = shirtArea
    ? shirtArea.w
    : isIdCard
      ? cardPreset[0]
      : usesCalcSize
        ? size!.widthCm
        : ownValid
          ? ownW
          : profile.presets[0][0];
  const drawH = shirtArea
    ? shirtArea.h
    : isIdCard
      ? cardPreset[1]
      : usesCalcSize
        ? size!.heightCm
        : ownValid
          ? ownH
          : profile.presets[0][1];
  const sizeValid = drawW > 0 && drawH > 0;
  const ratio = sizeValid ? drawW / drawH : 1;
  // Karya dan penempatan aktif mengikuti sisi yang sedang dilihat.
  const artwork = artworks[view];
  const placement = placements[view];
  const setPlacement = (next: ArtPlacement | ((current: ArtPlacement) => ArtPlacement)) => {
    setPlacements((current) => ({
      ...current,
      [view]: typeof next === 'function' ? next(current[view]) : next,
    }));
  };

  const stageW = stage.w || 320;
  const stageH = stage.h || 300;
  const kind = profile.kind;
  const layout = useMemo(
    () =>
      kind === 'shirt'
        ? shirtLayout(stageW, stageH, { size: shirtSize, view, oversized, artWCm: drawW, artHCm: drawH })
        : layoutMockup(kind, stageW, stageH, ratio),
    [kind, stageW, stageH, ratio, shirtSize, oversized, view, drawW, drawH],
  );

  const countGroup = service.option_groups.find((g) => g.select_type === 'count');
  const eyelets = countGroup ? Math.min(EYELET_MAX, Number(selectedValues(selected, countGroup.code)[0]) || 0) : 0;

  const specs: Array<{ label: string; value: string }> = [
    { label: shirtArea ? 'Area cetak' : 'Ukuran', value: `${formatCm(drawW)} × ${formatCm(drawH)} cm` },
    { label: 'Jumlah', value: `${qty} ${service.unit_label || 'unit'}` },
  ];
  for (const group of service.option_groups) {
    if (group.select_type === 'breakdown') {
      const parts = group.options.filter((o) => (counts[o.code] ?? 0) > 0).map((o) => `${o.label} ${counts[o.code]} pcs`);
      if (parts.length > 0) specs.push({ label: group.label, value: parts.join(', ') });
      continue;
    }
    if (group.select_type === 'count') {
      const count = Number(selectedValues(selected, group.code)[0]) || 0;
      if (count > 0) specs.push({ label: group.label, value: `${count} pcs` });
      continue;
    }
    const chosen = selectedValues(selected, group.code);
    const labels = group.options.filter((o) => chosen.includes(o.code)).map((o) => o.label);
    if (labels.length > 0) specs.push({ label: group.label, value: labels.join(', ') });
  }

  const check =
    artwork && sizeValid
      ? artworkCheck({ pxW: artwork.pxW, pxH: artwork.pxH, widthCm: drawW, heightCm: drawH, profile })
      : null;

  const reducedMotion = prefersReducedMotion();

  // Kecepatan disimpan di ref agar mengubahnya tidak memutar ulang animasi.
  useEffect(() => {
    speedRef.current = speed;
    tlRef.current?.timeScale(speed);
  }, [speed]);

  // Animasi masuk. Diulang saat jenis, easing, atau tombol putar ulang berubah.
  useLayoutEffect(() => {
    const root = stageRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ timeScale: speedRef.current });
      // Hanya animasikan target yang benar-benar ada di tampilan ini. GSAP
      // memperingatkan target yang tidak ditemukan, dan itu bukan kondisi rusak
      // (mis. tampilan 3D tidak punya elemen dimensi 2D).
      const has = (selector: string) => root.querySelector(selector) !== null;
      if (has(PRODUCT)) addEntrance(tl, anim, MOCKUP_EASES[ease].gsap);
      if (has('[data-shadow]')) {
        tl.fromTo(
          '[data-shadow]',
          { opacity: 0, scaleX: 0.5 },
          { opacity: 1, scaleX: 1, duration: 0.9, ease: 'power2.out' },
          0.15,
        );
      }
      if (has('[data-dim="w"]')) {
        tl.fromTo(
          '[data-dim="w"]',
          { scaleX: 0, opacity: 0 },
          { scaleX: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
          '>-0.2',
        );
      }
      if (has('[data-dim="h"]')) {
        tl.fromTo(
          '[data-dim="h"]',
          { scaleY: 0, opacity: 0 },
          { scaleY: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
          '<',
        );
      }
      if (prefersReducedMotion()) tl.progress(1);
      tlRef.current = tl;
    }, root);
    return () => {
      ctx.revert();
      tlRef.current = null;
    };
    // Ukuran dan rasio sengaja tidak memicu ulang: objek hanya menyesuaikan diri.
  }, [anim, ease, playKey, profile.kind, show3d]);

  // Gerak halus: objek melayang pelan. Dimatikan untuk pengguna yang minta reduced motion.
  useEffect(() => {
    const el = floatRef.current;
    if (!el || !idle || reducedMotion) return;
    const tween = gsap.to(el, { y: -7, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    return () => {
      tween.kill();
      gsap.set(el, { y: 0 });
    };
  }, [idle, reducedMotion]);

  // Bersihkan URL objek per sisi; mengganti sisi belakang tidak memutus sisi depan.
  useEffect(() => {
    const url = artworks.depan?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [artworks.depan]);
  useEffect(() => {
    const url = artworks.belakang?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [artworks.belakang]);

  // Sisi belakang tidak tersedia lagi: kembali ke depan agar tidak menampilkan kanvas kosong.
  useEffect(() => {
    if (!supportsBack) setView('depan');
  }, [supportsBack]);

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setFileError('Pilih berkas PNG, JPG, atau WebP.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setFileError('');
      setSnapNote('');
      setPlacements((current) => ({ ...current, [view]: DEFAULT_ART_PLACEMENT }));
      setArtworks((current) => ({
        ...current,
        [view]: { url, name: file.name, pxW: img.naturalWidth, pxH: img.naturalHeight },
      }));
      if (view === 'belakang') setSnapNote('Desain sisi belakang siap. Tekan "Putar ulang" untuk melihat animasi balik.');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setFileError('Gambar tidak bisa dibaca. Coba simpan ulang sebagai PNG atau JPG.');
    };
    img.src = url;
  }

  function handleCapture3d() {
    const data = mockup3dRef.current?.capture();
    if (!data) {
      setSnapNote('Pratinjau 3D belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }
    const link = document.createElement('a');
    link.href = data;
    link.download = `intorma-${service.id}-${view}.png`;
    link.click();
    setSnapNote('Pratinjau PNG diunduh.');
  }

  const art = { left: layout.artX, top: layout.artY, width: layout.artW, height: layout.artH };
  const artLabelW = formatCm(drawW);
  const artLabelH = formatCm(drawH);
  const dims = showDims && sizeValid && !show3d && artOn;

  function renderProduct() {
    if (profile.kind === 'shirt') {
      return (
        <>
          <svg viewBox="0 0 200 220" preserveAspectRatio="none" className="absolute inset-0 h-full w-full drop-shadow-sm" aria-hidden>
            <path
              d="M62 12 Q100 32 138 12 L182 34 L200 80 L170 92 L166 70 L166 214 L34 214 L34 70 L30 92 L0 80 L18 34 Z"
              fill={shirtColor}
              stroke="#a1a1aa"
              strokeWidth="1.5"
            />
          </svg>
          {artOn && (
            <div className="absolute overflow-hidden" style={art}>
              <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
            </div>
          )}
        </>
      );
    }
    if (profile.kind === 'xbanner') {
      const pole = layout.outerH - layout.artH;
      return (
        <>
          <div className="absolute w-[3px] rounded-full bg-zinc-400" style={{ left: '18%', top: layout.artH, height: pole }} />
          <div className="absolute w-[3px] rounded-full bg-zinc-400" style={{ left: '82%', top: layout.artH, height: pole }} />
          <div className="absolute h-1.5 rounded-full bg-zinc-600" style={{ left: '22%', width: '56%', top: layout.outerH - 6 }} />
          <div className="absolute overflow-hidden shadow-md" style={art}>
            <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
          </div>
        </>
      );
    }
    if (profile.kind === 'idcard') {
      return (
        <div
          className="absolute inset-0 overflow-hidden rounded-[5.9%] bg-zinc-100 shadow-[0_20px_32px_-16px_rgba(0,0,0,0.6)] ring-1 ring-black/10"
          data-side={view}
        >
          <div className="absolute inset-0">
            <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
          </div>
          {/* Kilap laminasi tipis khas kartu PVC, bukan bagian dari desain. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.3)_0%,rgba(255,255,255,0)_32%,rgba(255,255,255,0.08)_62%,rgba(255,255,255,0.35)_100%)] mix-blend-soft-light"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[3.8%] h-[4.5%] w-[9%] -translate-x-1/2 rounded-full border border-zinc-400/70 bg-zinc-300/60 shadow-inner"
          />
          <span className="pointer-events-none absolute right-[4%] top-[5%] rounded-sm bg-white/85 px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-wider text-zinc-600 shadow-sm">
            {view === 'belakang' ? 'Sisi belakang' : 'Sisi depan'} · CR80
          </span>
        </div>
      );
    }
    if (profile.kind === 'poster') {
      return (
        <>
          <div className="absolute inset-0 bg-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.5)]" />
          <div className="absolute overflow-hidden" style={art}>
            <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
          </div>
        </>
      );
    }
    if (profile.kind === 'sticker') {
      return (
        <>
          <div className="absolute inset-0 rounded-[12%] bg-white shadow-[0_12px_20px_-10px_rgba(0,0,0,0.5)]" />
          <div className="absolute overflow-hidden rounded-[8%]" style={art}>
            <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
          </div>
        </>
      );
    }
    if (profile.kind === 'card') {
      return (
        <div className="absolute inset-0 overflow-hidden rounded-[4%] shadow-[0_18px_28px_-14px_rgba(0,0,0,0.55)]">
          <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
        </div>
      );
    }
    // banner: kain dengan mata ayam di tepi atas dan bawah.
    const top = Math.ceil(eyelets / 2);
    const bottom = Math.floor(eyelets / 2);
    return (
      <>
        <div className="absolute overflow-hidden shadow-[0_10px_18px_-10px_rgba(0,0,0,0.45)]" style={art}>
          <ArtFace
              artwork={artwork}
              placement={placement}
              finish={finish}
              guides={showDims}
              interactive={artOn}
              onPlacementChange={setPlacement}
            />
          {eyelets > 0 &&
            [
              ...evenPositions(top).map((x) => ({ x, y: 4 })),
              ...evenPositions(bottom).map((x) => ({ x, y: 96 })),
            ].map((p, i) => (
              <span
                key={i}
                className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-200 ring-2 ring-zinc-500"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              />
            ))}
        </div>
      </>
    );
  }

  return (
    <section className="grid gap-3 rounded-xl border border-[var(--v2-border-base)] bg-[var(--card)] p-4" aria-label="Mockup siap cetak">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">Pratinjau cetak</h2>
          <p className="text-xs text-[var(--v2-text-muted)]">Lihat ukuran dan hasil desain Anda sebelum dicetak.</p>
        </div>
        <button
          type="button"
          onClick={() => setPlayKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-2.5 py-1.5 text-xs text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-text-base)]"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Putar ulang
        </button>
      </div>

      <div
        ref={stageRef}
        role="img"
        aria-label={`Pratinjau ${service.name}, ${formatCm(drawW)} kali ${formatCm(drawH)} cm`}
        className="relative h-[300px] overflow-hidden rounded-lg border border-[var(--v2-border-base)] sm:h-[340px]"
        style={{ background: SCENE_STYLE[scene] }}
      >
        {show3d && sizeValid && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-[10px] font-medium text-zinc-700 shadow-sm backdrop-blur-sm dark:bg-zinc-900/75 dark:text-zinc-200">
              <Move className="size-3" aria-hidden />
              {artwork && artOn ? 'Seret desain di permukaan' : 'Geser untuk memutar'}
            </span>
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => mockup3dRef.current?.resetCamera()}
                aria-label="Atur ulang kamera"
                className="inline-flex size-8 items-center justify-center rounded-md border border-white/50 bg-white/80 text-zinc-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/75 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <RotateCcw className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={handleCapture3d}
                aria-label="Unduh pratinjau PNG"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/50 bg-white/80 px-2.5 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/75 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Camera className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">PNG</span>
              </button>
            </div>
          </div>
        )}
        {show3d && sizeValid ? (
          <Suspense fallback={null}>
            <Mockup3D
              ref={mockup3dRef}
              kind={profile.kind}
              widthCm={drawW}
              heightCm={drawH}
              shirtSize={shirtSize}
              shirtColor={shirtColor}
              oversized={oversized}
              artOn={artOn}
              view={view}
              eyelets={eyelets}
              artUrl={artwork?.url ?? null}
              anim={anim}
              gsapEase={MOCKUP_EASES[ease].gsap}
              speed={speed}
              playKey={playKey}
              idle={idle}
              artPlacement={placement}
              artRatio={artwork ? artwork.pxW / artwork.pxH : 1}
              finish={finish}
              showGuides={showDims}
              onArtPlacementChange={setPlacement}
            />
          </Suspense>
        ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          {sizeValid && (
            <div ref={floatRef} className="relative will-change-transform">
              <div
                data-product
                className="relative will-change-transform"
                style={{ width: layout.outerW, height: layout.outerH, transformOrigin: '50% 50%' }}
              >
                {renderProduct()}
                <div data-shadow className="pointer-events-none absolute -bottom-3 inset-x-[6%] h-3 rounded-[50%] bg-black/35 blur-[3px]" />
                {dims && (
                  <div className="pointer-events-none absolute" style={art}>
                    <DimensionLines widthLabel={artLabelW} heightLabel={artLabelH} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showFxControls}
            onClick={() => setShowFxControls((v) => !v)}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-2.5 text-xs font-medium text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
          >
            {showFxControls ? 'Sembunyikan kontrol animasi & 3D' : 'Atur animasi & pratinjau 3D'}
          </button>
          {canWebgl && !showFxControls && (
            <button type="button" aria-pressed={use3d} onClick={() => setUse3d((v) => !v)} className={chipClass(use3d)}>
              Model 3D
            </button>
          )}
        </div>
        {showFxControls && (
          <div role="group" aria-label="Jenis animasi" className="flex flex-wrap gap-1.5">
            {MOCKUP_ANIMATIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={anim === item.key}
                onClick={() => setAnim(item.key)}
                className={chipClass(anim === item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        {profile.kind !== 'shirt' && hasTwoSidedOption && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--v2-text-muted)]">
              <FlipHorizontal2 className="size-3.5" aria-hidden />
              Bolak-balik
            </span>
            <div role="group" aria-label="Sisi desain" className="flex flex-wrap gap-1.5">
              {(['depan', 'belakang'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={view === item}
                  disabled={item === 'belakang' && !supportsBack}
                  onClick={() => setView(item)}
                  className={
                    chipClass(view === item) +
                    (item === 'belakang' && !supportsBack ? ' disabled:cursor-not-allowed disabled:opacity-40' : '')
                  }
                >
                  {item === 'depan' ? 'Sisi depan' : 'Sisi belakang'}
                </button>
              ))}
            </div>
            <span
              className={
                supportsBack
                  ? 'rounded-full border border-[var(--v2-success-border)] bg-[var(--v2-success-fg)]/[0.08] px-2 py-0.5 text-[10px] font-medium text-[var(--v2-success-fg)]'
                  : 'rounded-full border border-[var(--v2-border-base)] px-2 py-0.5 text-[10px] font-medium text-[var(--v2-text-muted)]'
              }
            >
              {supportsBack ? '2 sisi aktif' : '1 sisi'}
            </span>
            {!supportsBack && (
              <span className="basis-full text-[11px] text-[var(--v2-text-muted)]">
                Pilih opsi <span className="font-medium text-[var(--v2-text-base)]">2 sisi</span> di kalkulator
                untuk membuka desain belakang.
              </span>
            )}
          </div>
        )}
        {showFxControls && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[var(--v2-text-muted)]">
            Kecepatan
            <Select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className={selectClass}
              aria-label="Kecepatan animasi"
            >
              {MOCKUP_SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--v2-text-muted)]">
            Easing
            <Select
              value={ease}
              onChange={(e) => setEase(e.target.value as MockupEase)}
              className={selectClass}
              aria-label="Easing animasi"
            >
              {Object.entries(MOCKUP_EASES).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--v2-text-muted)]">
            Latar
            <Select
              value={scene}
              onChange={(e) => setScene(e.target.value as MockupScene)}
              className={selectClass}
              aria-label="Latar pratinjau"
            >
              {MOCKUP_SCENES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          {canWebgl && (
            <button type="button" aria-pressed={use3d} onClick={() => setUse3d((v) => !v)} className={chipClass(use3d)}>
              Model 3D
            </button>
          )}
          {!show3d && (
            <button type="button" aria-pressed={showDims} onClick={() => setShowDims((v) => !v)} className={chipClass(showDims)}>
              Garis ukuran
            </button>
          )}
          <button type="button" aria-pressed={idle} onClick={() => setIdle((v) => !v)} className={chipClass(idle)}>
            Gerak halus
          </button>
        </div>
        )}
      </div>

      <div className="grid gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--v2-text-base)]">Penempatan &amp; finishing</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
              {artOn
                ? 'Seret desain langsung di pratinjau, atau atur presisi lewat penggeser.'
                : 'Pindah ke sisi depan untuk mengatur posisi sablon.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlacement(DEFAULT_ART_PLACEMENT)}
            disabled={!artOn}
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1 text-[11px] text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] disabled:opacity-40"
          >
            <RotateCcw className="size-3" aria-hidden />
            Reset
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-[11px] text-[var(--v2-text-muted)]">
            <span className="flex items-center justify-between gap-2">
              <span>Skala desain</span>
              <span className="font-mono tabular-nums text-[var(--v2-text-muted)]">
                {Math.round(placement.scale * 100)}%
              </span>
            </span>
            <input
              type="range"
              min={30}
              max={250}
              step={1}
              value={Math.round(placement.scale * 100)}
              disabled={!artOn}
              onChange={(event) =>
                setPlacement((current) => ({
                  ...current,
                  scale: Number(event.target.value) / 100,
                }))
              }
              className="h-1.5 w-full cursor-pointer accent-[var(--v2-bg-accent)] disabled:cursor-not-allowed disabled:opacity-40"
            />
          </label>
          <label className="grid gap-1.5 text-[11px] text-[var(--v2-text-muted)]">
            <span className="flex items-center justify-between gap-2">
              <span>Rotasi</span>
              <span className="font-mono tabular-nums text-[var(--v2-text-muted)]">
                {Math.round(placement.rotation)}°
              </span>
            </span>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={Math.round(placement.rotation)}
              disabled={!artOn}
              onChange={(event) =>
                setPlacement((current) => ({
                  ...current,
                  rotation: Number(event.target.value),
                }))
              }
              className="h-1.5 w-full cursor-pointer accent-[var(--v2-bg-accent)] disabled:cursor-not-allowed disabled:opacity-40"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] text-[var(--v2-text-muted)]">Muat</span>
          {(['cover', 'contain'] as const).map((fit) => (
            <button
              key={fit}
              type="button"
              aria-pressed={placement.fit === fit}
              disabled={!artOn}
              onClick={() => setPlacement((current) => ({ ...current, fit }))}
              className={`${chipClass(placement.fit === fit)} disabled:opacity-40`}
            >
              {fit === 'cover' ? 'Penuhi area' : 'Utuh'}
            </button>
          ))}
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-[var(--v2-border-base)]" />
          <span className="mr-0.5 text-[11px] text-[var(--v2-text-muted)]">Finishing</span>
          {MOCKUP_FINISHES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={finish === item.key}
              title={item.hint}
              onClick={() => setFinish(item.key)}
              className={chipClass(finish === item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
          <span>
            X {Math.round(placement.xPct)}% · Y {Math.round(placement.yPct)}% · {placement.fit === 'cover' ? 'cover' : 'contain'}
          </span>
          <span aria-live="polite">{snapNote}</span>
        </div>
      </div>

      <div className="grid gap-3 border-t border-[var(--v2-border-base)] pt-3 sm:grid-cols-2">
        <div className="grid gap-2">
          {shirtArea ? (
            <div className="grid gap-2">
              <div role="group" aria-label="Tampak kaos" className="flex flex-wrap gap-1.5">
                {(['depan', 'belakang'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={view === item}
                    onClick={() => setView(item)}
                    className={chipClass(view === item)}
                  >
                    {item === 'depan' ? 'Depan' : 'Belakang'}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--v2-text-muted)]">
                Area cetak maksimum {formatCm(drawW)} × {formatCm(drawH)} cm. Desain Anda dipas di dalam area ini.
              </p>
              {!artOn && (
                <p className="text-xs text-[var(--v2-warning-fg)]">
                  Sablon hanya di depan (1 titik). Pilih 2 titik di kalkulator untuk sablon belakang.
                </p>
              )}
            </div>
          ) : isIdCard ? (
            <div className="grid gap-2">
              <p className="text-xs text-[var(--v2-text-muted)]">
                Kartu CR80 {orientation === 'potret' ? 'potret' : 'lanskap'} {formatCm(drawW)} × {formatCm(drawH)} cm,
                sudut membulat, tebal 0,76 mm.
              </p>
              <div role="group" aria-label="Orientasi kartu" className="flex flex-wrap gap-1.5">
                {(['lanskap', 'potret'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={orientation === item}
                    disabled={!onOptionChange}
                    onClick={() => onOptionChange?.('orientasi', item)}
                    className={chipClass(orientation === item) + ' disabled:cursor-not-allowed disabled:opacity-40'}
                  >
                    {item === 'lanskap' ? 'Lanskap 8,6 × 5,4' : 'Potret 5,4 × 8,6'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[var(--v2-text-muted)]">
                Orientasi juga tersedia sebagai opsi di kalkulator. Kartu selalu tampil bolak-balik saat opsi 2 sisi dipilih.
              </p>
            </div>
          ) : usesCalcSize ? (
            <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-3 py-2.5 text-xs">
              <span className="text-[var(--v2-text-muted)]">Ukuran pratinjau</span>
              <span className="font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                {formatCm(drawW)} × {formatCm(drawH)} cm
              </span>
            </div>
          ) : (
            <div className="grid gap-2">
              <div className="grid grid-cols-3 gap-1.5">
                {profile.presets.map(([w, h]) => {
                  const active = ownValid && ownW === w && ownH === h;
                  return (
                    <button
                      key={`${w}x${h}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOwnSize({ w: String(w), h: String(h) })}
                      className={chipClass(active) + ' min-w-0 justify-center whitespace-nowrap px-1.5 text-[10px]'}
                    >
                      {formatCm(w)} × {formatCm(h)} cm
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-xs text-[var(--v2-text-muted)]">
                  Lebar (cm)
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.1"
                    value={ownSize.w}
                    onChange={(e) => setOwnSize((s) => ({ ...s, w: e.target.value }))}
                    className={selectClass}
                  />
                </label>
                <label className="grid gap-1 text-xs text-[var(--v2-text-muted)]">
                  Tinggi (cm)
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.1"
                    value={ownSize.h}
                    onChange={(e) => setOwnSize((s) => ({ ...s, h: e.target.value }))}
                    className={selectClass}
                  />
                </label>
              </div>
            </div>
          )}

          <dl className="grid gap-1 text-xs">
            {specs.map((spec) => (
              <div key={spec.label} className="flex gap-2">
                <dt className="shrink-0 text-[var(--v2-text-muted)]">{spec.label}</dt>
                <dd className="min-w-0 text-[var(--v2-text-base)]">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="grid content-start gap-2 text-xs">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">
            Desain sisi {view === 'depan' ? 'depan' : 'belakang'}
            {view === 'belakang' && !artwork ? ' · opsional' : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-[var(--v2-border-base)] px-3 py-2 text-[var(--v2-text-base)] transition-colors hover:border-[var(--v2-border-focus)]">
              <Upload className="size-3.5" aria-hidden />
              {artwork ? 'Ganti desain' : 'Unggah desain'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleFile} />
            </label>
            {artwork && (
              <button
                type="button"
                onClick={() => setArtworks((current) => ({ ...current, [view]: null }))}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
              >
                <X className="size-3.5" aria-hidden />
                Hapus
              </button>
            )}
          </div>
          {fileError && <p className="text-[var(--v2-danger-fg)]">{fileError}</p>}
          {artwork && check ? (
            <div className="grid gap-1 text-[var(--v2-text-muted)]">
              <p className="truncate text-[var(--v2-text-base)]" title={artwork.name}>
                {artwork.name} · {artwork.pxW} × {artwork.pxH} px
              </p>
              <p>
                Resolusi efektif <span className="font-medium text-[var(--v2-text-base)]">{check.dpi} dpi</span> ·{' '}
                {check.level === 'baik'
                  ? 'sesuai untuk cetak'
                  : check.level === 'cukup'
                    ? `cukup untuk jarak pandang (ideal ${profile.dpiIdeal} dpi)`
                    : `di bawah standar (minimal ${profile.dpiMin} dpi)`}
              </p>
              <p>
                {check.cropPct === 0
                  ? 'Rasio file pas dengan ukuran cetak.'
                  : `Sekitar ${check.cropPct}% sisi file akan terpotong jika dipas penuh ke ukuran cetak.`}
              </p>
            </div>
          ) : (
            <p className="text-[var(--v2-text-muted)]">
              Unggah desain untuk memeriksa resolusi dan rasio. File hanya dibuka di browser ini, tidak diunggah.
            </p>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[var(--v2-text-muted)]">
        Pratinjau ini ilustrasi. Warna dan finishing hasil cetak bisa sedikit berbeda.
      </p>
    </section>
  );
}

const selectClass =
  'h-8 w-full min-w-0 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 text-xs text-[var(--v2-text-base)] focus:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]';

function chipClass(active: boolean): string {
  return `rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
    active
      ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
      : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
  }`;
}
