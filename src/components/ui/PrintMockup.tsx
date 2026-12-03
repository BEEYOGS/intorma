import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
import type { QuoteSelection, Service } from '../../lib/types';
import { parseBreakdown } from '../../lib/pricing';
import {
  MOCKUP_ANIMATIONS,
  MOCKUP_EASES,
  MOCKUP_SCENES,
  MOCKUP_SPEEDS,
  artworkCheck,
  formatCm,
  layoutMockup,
  mockupProfileFor,
  SHIRT_COLOR_HEX,
  shirtLayout,
  shirtPrintAreaCm,
  type MockupAnim,
  type MockupEase,
  type MockupScene,
  type ShirtView,
} from '../../lib/mockup';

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
  dinding: 'linear-gradient(to bottom, #efebe4 0%, #e2ddd3 78%, #cbc4b8 78%, #c2bbae 100%)',
  meja: 'linear-gradient(to bottom, #f7f4ef 0%, #efe9df 60%, #a07a57 60%, #7d5b3c 100%)',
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

function ArtFace({ artwork }: { artwork: Artwork | null }) {
  if (artwork) {
    return (
      <img
        src={artwork.url}
        alt={`Desain: ${artwork.name}`}
        draggable={false}
        className="h-full w-full object-cover"
      />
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

export function PrintMockup({ service, qty, selected, size }: PrintMockupProps) {
  const profile = mockupProfileFor(service.id);
  const usesCalcSize = Boolean(size);

  // Kaos: warna, jenis, rincian ukuran, dan titik sablon dari pilihan kalkulator.
  const counts = shirtBreakdown(service, selected);
  const shirtSize = dominantSize(counts);
  const shirtColor = SHIRT_COLOR_HEX[selectedValues(selected, 'warna')[0] ?? 'putih'] ?? SHIRT_COLOR_HEX.putih;
  const oversized = selectedValues(selected, 'jenis')[0] === 'oversized';
  const titik = selectedValues(selected, 'titik')[0] ?? '1';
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
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [fileError, setFileError] = useState('');
  const [stage, setStage] = useState({ w: 0, h: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const speedRef = useRef(speed);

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
  const shirtArea = profile.kind === 'shirt' ? shirtPrintAreaCm(shirtSize, view) : null;
  const artOn = profile.kind !== 'shirt' || view === 'depan' || titik !== '1';
  const drawW = shirtArea ? shirtArea.w : usesCalcSize ? size!.widthCm : ownValid ? ownW : profile.presets[0][0];
  const drawH = shirtArea ? shirtArea.h : usesCalcSize ? size!.heightCm : ownValid ? ownH : profile.presets[0][1];
  const sizeValid = drawW > 0 && drawH > 0;
  const ratio = sizeValid ? drawW / drawH : 1;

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
      addEntrance(tl, anim, MOCKUP_EASES[ease].gsap);
      tl.fromTo(
        '[data-shadow]',
        { opacity: 0, scaleX: 0.5 },
        { opacity: 1, scaleX: 1, duration: 0.9, ease: 'power2.out' },
        0.15,
      );
      tl.fromTo(
        '[data-dim="w"]',
        { scaleX: 0, opacity: 0 },
        { scaleX: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
        '>-0.2',
      );
      tl.fromTo(
        '[data-dim="h"]',
        { scaleY: 0, opacity: 0 },
        { scaleY: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
        '<',
      );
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

  // Bersihkan URL objek saat desain diganti atau panel ditutup.
  useEffect(() => {
    const url = artwork?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [artwork]);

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
      setArtwork({ url, name: file.name, pxW: img.naturalWidth, pxH: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setFileError('Gambar tidak bisa dibaca. Coba simpan ulang sebagai PNG atau JPG.');
    };
    img.src = url;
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
              <ArtFace artwork={artwork} />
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
            <ArtFace artwork={artwork} />
          </div>
        </>
      );
    }
    if (profile.kind === 'poster') {
      return (
        <>
          <div className="absolute inset-0 bg-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.5)]" />
          <div className="absolute overflow-hidden" style={art}>
            <ArtFace artwork={artwork} />
          </div>
        </>
      );
    }
    if (profile.kind === 'sticker') {
      return (
        <>
          <div className="absolute inset-0 rounded-[12%] bg-white shadow-[0_12px_20px_-10px_rgba(0,0,0,0.5)]" />
          <div className="absolute overflow-hidden rounded-[8%]" style={art}>
            <ArtFace artwork={artwork} />
          </div>
        </>
      );
    }
    if (profile.kind === 'card') {
      return (
        <div className="absolute inset-0 overflow-hidden rounded-[4%] shadow-[0_18px_28px_-14px_rgba(0,0,0,0.55)]">
          <ArtFace artwork={artwork} />
        </div>
      );
    }
    // banner: kain dengan mata ayam di tepi atas dan bawah.
    const top = Math.ceil(eyelets / 2);
    const bottom = Math.floor(eyelets / 2);
    return (
      <>
        <div className="absolute overflow-hidden shadow-[0_10px_18px_-10px_rgba(0,0,0,0.45)]" style={art}>
          <ArtFace artwork={artwork} />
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
    <section className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4" aria-label="Mockup siap cetak">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Pratinjau cetak</h3>
          <p className="text-xs text-[var(--text-muted)]">Lihat ukuran dan hasil desain Anda sebelum dicetak.</p>
        </div>
        <button
          type="button"
          onClick={() => setPlayKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Putar ulang
        </button>
      </div>

      <div
        ref={stageRef}
        role="img"
        aria-label={`Pratinjau ${service.name}, ${formatCm(drawW)} kali ${formatCm(drawH)} cm`}
        className="relative h-[300px] overflow-hidden rounded-lg border border-[var(--border)] sm:h-[340px]"
        style={{ background: SCENE_STYLE[scene] }}
      >
        {show3d && sizeValid ? (
          <Suspense fallback={null}>
            <Mockup3D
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
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
            Kecepatan
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className={selectClass}
            >
              {MOCKUP_SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
            Easing
            <select value={ease} onChange={(e) => setEase(e.target.value as MockupEase)} className={selectClass}>
              {Object.entries(MOCKUP_EASES).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
            Latar
            <select value={scene} onChange={(e) => setScene(e.target.value as MockupScene)} className={selectClass}>
              {MOCKUP_SCENES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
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
      </div>

      <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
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
              <p className="text-xs text-[var(--text-muted)]">
                Area cetak maksimum {formatCm(drawW)} × {formatCm(drawH)} cm. Desain Anda dipas di dalam area ini.
              </p>
              {!artOn && (
                <p className="text-xs text-[var(--warning)]">
                  Sablon hanya di depan (1 titik). Pilih 2 titik di kalkulator untuk sablon belakang.
                </p>
              )}
            </div>
          ) : usesCalcSize ? (
            <p className="text-xs text-[var(--text-muted)]">
              Ukuran mengikuti kalkulator: {formatCm(drawW)} × {formatCm(drawH)} cm.
            </p>
          ) : (
            <div className="grid gap-2">
              <div className="flex flex-wrap gap-1.5">
                {profile.presets.map(([w, h]) => {
                  const active = ownValid && ownW === w && ownH === h;
                  return (
                    <button
                      key={`${w}x${h}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOwnSize({ w: String(w), h: String(h) })}
                      className={chipClass(active)}
                    >
                      {formatCm(w)} × {formatCm(h)} cm
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-xs text-[var(--text-muted)]">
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
                <label className="grid gap-1 text-xs text-[var(--text-muted)]">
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
                <dt className="shrink-0 text-[var(--text-muted)]">{spec.label}</dt>
                <dd className="min-w-0 text-[var(--text-primary)]">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="grid content-start gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-[var(--border)] px-3 py-2 text-[var(--text-primary)] transition-colors hover:border-[#0070f3]">
              <Upload className="size-3.5" aria-hidden />
              {artwork ? 'Ganti desain' : 'Unggah desain (uji)'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleFile} />
            </label>
            {artwork && (
              <button
                type="button"
                onClick={() => setArtwork(null)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="size-3.5" aria-hidden />
                Hapus
              </button>
            )}
          </div>
          {fileError && <p className="text-red-600">{fileError}</p>}
          {artwork && check ? (
            <div className="grid gap-1 text-[var(--text-muted)]">
              <p className="truncate text-[var(--text-primary)]" title={artwork.name}>
                {artwork.name} · {artwork.pxW} × {artwork.pxH} px
              </p>
              <p>
                Resolusi efektif <span className="font-medium text-[var(--text-primary)]">{check.dpi} dpi</span> ·{' '}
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
            <p className="text-[var(--text-muted)]">
              Unggah desain untuk memeriksa resolusi dan rasio. File hanya dibuka di browser ini, tidak diunggah.
            </p>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        Pratinjau ini ilustrasi. Warna dan finishing hasil cetak bisa sedikit berbeda.
      </p>
    </section>
  );
}

const selectClass =
  'h-8 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 text-xs text-[var(--text-primary)] focus:border-[#0070f3] focus:outline-none';

function chipClass(active: boolean): string {
  return `rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
    active
      ? 'border-[#0070f3] bg-[#0070f3]/10 text-[var(--text-primary)]'
      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
  }`;
}
