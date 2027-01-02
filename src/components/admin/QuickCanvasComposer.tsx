import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, RotateCcw, Sparkles, Upload } from '../ui/d2-icons';
import { copyText } from '../../lib/clipboard';

export interface ComposerAsset {
  file: string;
  url: string;
  title: string;
  category: string;
}

interface CanvasFormat {
  id: string;
  label: string;
  w: number;
  h: number;
}

const FORMATS: readonly CanvasFormat[] = [
  { id: 'ig_post', label: 'IG Post (1080×1080)', w: 1080, h: 1080 },
  { id: 'ig_story', label: 'IG Story (1080×1920)', w: 1080, h: 1920 },
  { id: 'spanduk', label: 'Spanduk 3:1 (1500×500)', w: 1500, h: 500 },
  { id: 'kartu_nama', label: 'Kartu Nama (1063×650)', w: 1063, h: 650 },
  { id: 'a4_poster', label: 'Poster A4 (1240×1754)', w: 1240, h: 1754 },
];

const BG_THEMES = [
  { id: 'dark_orange', label: 'Hitam Oranye', c1: '#09090b', c2: '#431407', text: '#fafafa', accent: '#f97316' },
  { id: 'midnight', label: 'Biru Malam', c1: '#020617', c2: '#1e3a8a', text: '#f8fafc', accent: '#38bdf8' },
  { id: 'emerald', label: 'Emerald Studio', c1: '#022c22', c2: '#065f46', text: '#ecfdf5', accent: '#34d399' },
  { id: 'crimson', label: 'Merah Promo', c1: '#450a0a', c2: '#991b1b', text: '#fef2f2', accent: '#fbbf24' },
  { id: 'clean_light', label: 'Putih Bersih', c1: '#ffffff', c2: '#f4f4f5', text: '#09090b', accent: '#ea580c' },
] as const;

const FONT_STYLES = [
  { id: 'sans', label: 'Sans Bold', family: 'Arial, Helvetica, sans-serif', weight: '900' },
  { id: 'serif', label: 'Serif Elegan', family: 'Georgia, "Times New Roman", serif', weight: '700' },
  { id: 'mono', label: 'Mono Teknis', family: '"Courier New", monospace', weight: '700' },
] as const;

type StampPos = 'top-left' | 'top-right' | 'bottom-right' | 'center' | 'custom';

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cw: number, ch: number) {
  const ir = img.width / Math.max(1, img.height);
  const cr = cw / Math.max(1, ch);
  let dw = cw;
  let dh = ch;
  let dx = 0;
  let dy = 0;
  if (ir > cr) {
    dh = ch;
    dw = ch * ir;
    dx = (cw - dw) / 2;
  } else {
    dw = cw;
    dh = cw / ir;
    dy = (ch - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

export function QuickCanvasComposer({ assets }: { assets: readonly ComposerAsset[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const draggingRef = useRef(false);

  const [formatId, setFormatId] = useState(FORMATS[0].id);
  const [themeId, setThemeId] = useState<string>(BG_THEMES[0].id);
  const [fontId, setFontId] = useState<string>(FONT_STYLES[0].id);
  const [headline, setHeadline] = useState('PROMO CETAK SPESIAL');
  const [subtext, setSubtext] = useState('Spanduk · Stiker · Kartu Nama · Jersey');
  const [footer, setFooter] = useState('in.torma Studio · Singkawang · WA 0896-1760-7952');
  const [fontScale, setFontScale] = useState(1);
  const [showGuides, setShowGuides] = useState(true);

  // Custom Background Photo
  const [bgPhotoUrl, setBgPhotoUrl] = useState('');
  const [bgPhotoImg, setBgPhotoImg] = useState<HTMLImageElement | null>(null);
  const [overlayDarkness, setOverlayDarkness] = useState(0.5);

  // Custom Sticker / Uploaded Logo Overlay
  const [stampUrl, setStampUrl] = useState('');
  const [stampPos, setStampPos] = useState<StampPos>('top-right');
  const [stampCustomXY, setStampCustomXY] = useState<{ x: number; y: number }>({ x: 0.78, y: 0.2 });
  const [stampScale, setStampScale] = useState(0.28);
  const [stampOpacity, setStampOpacity] = useState(1);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [copiedSpec, setCopiedSpec] = useState(false);

  const format = FORMATS.find((f) => f.id === formatId) ?? FORMATS[0];
  const theme = BG_THEMES.find((t) => t.id === themeId) ?? BG_THEMES[0];
  const font = FONT_STYLES.find((f) => f.id === fontId) ?? FONT_STYLES[0];

  useEffect(() => {
    if (!bgPhotoUrl) {
      setBgPhotoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setBgPhotoImg(img);
    img.onerror = () => setBgPhotoImg(null);
    img.src = bgPhotoUrl;
  }, [bgPhotoUrl]);

  useEffect(() => {
    if (!stampUrl) {
      setLoadedImg(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImg(img);
    img.onerror = () => setLoadedImg(null);
    img.src = stampUrl;
  }, [stampUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = format.w;
    canvas.height = format.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Background (uploaded photo or gradient theme)
    if (bgPhotoImg) {
      drawCoverImage(ctx, bgPhotoImg, format.w, format.h);
      ctx.fillStyle = `rgba(9, 9, 11, ${overlayDarkness})`;
      ctx.fillRect(0, 0, format.w, format.h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, format.w, format.h);
      grad.addColorStop(0, theme.c1);
      grad.addColorStop(1, theme.c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, format.w, format.h);
    }

    // 2. Subtle geometric accent ring
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = bgPhotoImg ? 0.22 : 0.14;
    ctx.lineWidth = Math.max(4, format.w * 0.012);
    ctx.beginPath();
    ctx.arc(format.w * 0.88, format.h * 0.18, Math.min(format.w, format.h) * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. Typography block
    const base = Math.min(format.w, format.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const headSize = Math.round(base * 0.088 * fontScale);
    ctx.fillStyle = bgPhotoImg ? '#fafafa' : theme.text;
    ctx.font = `${font.weight} ${headSize}px ${font.family}`;
    ctx.fillText(headline || ' ', format.w / 2, format.h * 0.43, format.w * 0.84);

    // Accent bar
    ctx.fillStyle = theme.accent;
    const barW = Math.round(format.w * 0.18);
    const barH = Math.max(6, Math.round(base * 0.01));
    ctx.fillRect((format.w - barW) / 2, format.h * 0.52, barW, barH);

    const subSize = Math.round(base * 0.036 * fontScale);
    ctx.fillStyle = bgPhotoImg ? '#e4e4e7' : theme.text;
    ctx.globalAlpha = 0.88;
    ctx.font = `600 ${subSize}px Arial, sans-serif`;
    ctx.fillText(subtext || ' ', format.w / 2, format.h * 0.6, format.w * 0.84);
    ctx.globalAlpha = 1;

    const footSize = Math.max(18, Math.round(base * 0.024));
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${footSize}px monospace`;
    ctx.fillText(footer || ' ', format.w / 2, format.h * 0.88, format.w * 0.88);

    // 4. Optional PNG Stamp / Uploaded Logo overlay
    if (loadedImg) {
      const targetW = Math.round(format.w * stampScale);
      const targetH = Math.round((loadedImg.height / Math.max(1, loadedImg.width)) * targetW);
      const pad = Math.round(Math.min(format.w, format.h) * 0.05);
      let x = pad;
      let y = pad;
      if (stampPos === 'top-right') {
        x = format.w - targetW - pad;
        y = pad;
      } else if (stampPos === 'bottom-right') {
        x = format.w - targetW - pad;
        y = format.h - targetH - pad;
      } else if (stampPos === 'center') {
        x = (format.w - targetW) / 2;
        y = (format.h - targetH) / 2;
      } else if (stampPos === 'custom') {
        x = format.w * stampCustomXY.x - targetW / 2;
        y = format.h * stampCustomXY.y - targetH / 2;
      }
      ctx.save();
      ctx.globalAlpha = stampOpacity;
      ctx.drawImage(loadedImg, x, y, targetW, targetH);
      ctx.restore();
    }

    // 5. Optional Safe Area guide overlay (excluded on export!)
    if (showGuides) {
      const safePad = Math.round(Math.min(format.w, format.h) * 0.05);
      ctx.save();
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = Math.max(2, Math.round(base * 0.003));
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(safePad, safePad, format.w - safePad * 2, format.h - safePad * 2);
      ctx.restore();
    }
  }, [
    format,
    theme,
    font,
    headline,
    subtext,
    footer,
    fontScale,
    showGuides,
    bgPhotoImg,
    overlayDarkness,
    loadedImg,
    stampPos,
    stampCustomXY,
    stampScale,
    stampOpacity,
  ]);

  const handleFileToDataUrl = (file: File | undefined, onLoad: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoad(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const updateDragFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !stampUrl) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0.05, Math.min(0.95, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0.05, Math.min(0.95, (clientY - rect.top) / Math.max(1, rect.height)));
    setStampPos('custom');
    setStampCustomXY({ x: nx, y: ny });
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wasGuides = showGuides;
    if (wasGuides) {
      setShowGuides(false);
      window.setTimeout(() => {
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `intorma-kanvas-${format.id}-${format.w}x${format.h}.png`;
        a.click();
        setShowGuides(true);
      }, 60);
      return;
    }
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `intorma-kanvas-${format.id}-${format.w}x${format.h}.png`;
    a.click();
  };

  const handleCopySpec = async () => {
    const text = `Kanvas in.torma: ${format.label} | Judul: "${headline}" | Sub: "${subtext}" | Tema: ${theme.label} | Font: ${font.label}`;
    const res = await copyText(text);
    if (res.ok) {
      setCopiedSpec(true);
      window.setTimeout(() => setCopiedSpec(false), 1500);
    }
  };

  const resetAll = () => {
    setFormatId(FORMATS[0].id);
    setThemeId(BG_THEMES[0].id);
    setFontId(FONT_STYLES[0].id);
    setHeadline('PROMO CETAK SPESIAL');
    setSubtext('Spanduk · Stiker · Kartu Nama · Jersey');
    setFooter('in.torma Studio · Singkawang · WA 0896-1760-7952');
    setFontScale(1);
    setBgPhotoUrl('');
    setOverlayDarkness(0.5);
    setStampUrl('');
    setStampPos('top-right');
    setStampScale(0.28);
    setStampOpacity(1);
    setShowGuides(true);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
      {/* Controls */}
      <section className="space-y-4 rounded-xl border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Kanvas Mini Studio Pro</h3>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 text-[11px] hover:bg-[var(--v2-bg-layer-02)]"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Ukuran Kanvas</p>
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormatId(f.id)}
                className={`min-h-9 cursor-pointer rounded-md border px-2.5 text-[11px] ${
                  formatId === f.id
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Upload Foto Latar */}
        <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold">Foto Latar Sendiri</p>
            {bgPhotoUrl && (
              <button
                type="button"
                onClick={() => setBgPhotoUrl('')}
                className="cursor-pointer text-[10px] text-rose-400 hover:underline"
              >
                Hapus Foto
              </button>
            )}
          </div>
          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileToDataUrl(e.target.files?.[0], setBgPhotoUrl)}
          />
          <button
            type="button"
            onClick={() => bgInputRef.current?.click()}
            className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-3 text-[11px] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-focus)] hover:text-[var(--v2-text-base)]"
          >
            <Upload className="size-3.5" aria-hidden="true" />
            {bgPhotoUrl ? 'Ganti Foto Latar' : 'Upload Foto / Mockup Latar'}
          </button>
          {bgPhotoUrl && (
            <label className="block text-[10px] text-[var(--v2-text-muted)]">
              Gelapkan Latar ({Math.round(overlayDarkness * 100)}%)
              <input
                type="range"
                min="0"
                max="0.85"
                step="0.05"
                value={overlayDarkness}
                onChange={(e) => setOverlayDarkness(Number(e.target.value))}
                className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
              />
            </label>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Tema Warna &amp; Aksen</p>
          <div className="flex flex-wrap gap-1.5">
            {BG_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] ${
                  themeId === t.id
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                }`}
              >
                <span className="size-2.5 rounded-full border border-white/20" style={{ backgroundColor: t.accent }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Gaya Font Judul</p>
          <div className="flex flex-wrap gap-1.5">
            {FONT_STYLES.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFontId(f.id)}
                className={`min-h-9 cursor-pointer rounded-md border px-2.5 text-[11px] ${
                  fontId === f.id
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Judul Utama
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Subjudul
            <input
              value={subtext}
              onChange={(e) => setSubtext(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Footer / Kontak
            <input
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Skala Teks ({Math.round(fontScale * 100)}%)
            <input
              type="range"
              min="0.6"
              max="1.5"
              step="0.05"
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--v2-bg-accent)]"
            />
          </label>
        </div>

        {/* Sticker / Custom Logo Upload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Stiker PNG / Logo Kustom</p>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileToDataUrl(e.target.files?.[0], setStampUrl)}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded border border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] px-2 text-[10px] font-semibold text-[var(--v2-text-base)]"
            >
              <Upload className="size-3" aria-hidden="true" />
              Upload Logo
            </button>
          </div>
          <div className="grid max-h-36 grid-cols-4 gap-1.5 overflow-y-auto rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-2">
            <button
              type="button"
              onClick={() => setStampUrl('')}
              className={`min-h-12 cursor-pointer rounded border px-1 text-[10px] ${
                !stampUrl ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]' : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)]'
              }`}
            >
              Tanpa
            </button>
            {assets.map((a) => (
              <button
                key={a.file}
                type="button"
                onClick={() => setStampUrl(a.url)}
                title={a.title}
                className={`flex min-h-12 cursor-pointer items-center justify-center rounded border p-1 ${
                  stampUrl === a.url ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)]' : 'border-[var(--v2-border-base)] bg-[#141418]'
                }`}
              >
                <img src={a.url} alt={a.title} className="max-h-10 max-w-full object-contain" />
              </button>
            ))}
          </div>
          {stampUrl && (
            <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-2.5">
              <p className="text-[10px] text-[var(--v2-text-muted)]">
                Tip: <strong>geser langsung stiker di kanvas kanan</strong> dengan mouse/sentuh!
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'top-left', label: 'Kiri Atas' },
                  { id: 'top-right', label: 'Kanan Atas' },
                  { id: 'bottom-right', label: 'Kanan Bawah' },
                  { id: 'center', label: 'Tengah' },
                ] as Array<{ id: StampPos; label: string }>).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setStampPos(p.id)}
                    className={`min-h-8 cursor-pointer rounded border px-2 text-[10px] ${
                      stampPos === p.id
                        ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                        : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[10px] text-[var(--v2-text-muted)]">
                  Ukuran ({Math.round(stampScale * 100)}%)
                  <input
                    type="range"
                    min="0.1"
                    max="0.65"
                    step="0.02"
                    value={stampScale}
                    onChange={(e) => setStampScale(Number(e.target.value))}
                    className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
                  />
                </label>
                <label className="block text-[10px] text-[var(--v2-text-muted)]">
                  Opasitas ({Math.round(stampOpacity * 100)}%)
                  <input
                    type="range"
                    min="0.2"
                    max="1"
                    step="0.05"
                    value={stampOpacity}
                    onChange={(e) => setStampOpacity(Number(e.target.value))}
                    className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--v2-text-muted)]">
          <input
            type="checkbox"
            checked={showGuides}
            onChange={(e) => setShowGuides(e.target.checked)}
            className="size-4 accent-[var(--v2-bg-accent)]"
          />
          Garis area aman (disembunyikan saat ekspor)
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]"
          >
            <Download className="size-4" aria-hidden="true" />
            Ekspor PNG ({format.w}×{format.h})
          </button>
          <button
            type="button"
            onClick={() => void handleCopySpec()}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs font-medium hover:bg-[var(--v2-bg-layer-02)]"
            title="Salin spesifikasi desain"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            {copiedSpec ? 'Tersalin!' : 'Spec'}
          </button>
        </div>
      </section>

      {/* Sticky Live Preview Canvas */}
      <section className="flex flex-col items-center justify-start rounded-xl border border-[var(--v2-border-base)] bg-[#0b0b0e] p-4 sm:p-6 lg:sticky lg:top-20 lg:self-start">
        <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--v2-text-muted)]">
          <span>Pratinjau Live · {format.w} × {format.h} px</span>
          <span>{stampUrl ? 'Seret stiker langsung di kanvas' : '100% Lokal di Browser'}</span>
        </div>
        <div className="flex max-h-[72vh] w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-black/50 p-2">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (!stampUrl) return;
              draggingRef.current = true;
              (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
              updateDragFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              updateDragFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            className={`max-h-[68vh] max-w-full touch-none rounded object-contain shadow-2xl ${stampUrl ? 'cursor-grab active:cursor-grabbing' : ''}`}
          />
        </div>
      </section>
    </div>
  );
}
