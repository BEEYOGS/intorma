import React, { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Sparkles } from '../ui/d2-icons';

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

type StampPos = 'top-left' | 'top-right' | 'bottom-right' | 'center';

export function QuickCanvasComposer({ assets }: { assets: readonly ComposerAsset[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [formatId, setFormatId] = useState(FORMATS[0].id);
  const [themeId, setThemeId] = useState<string>(BG_THEMES[0].id);
  const [headline, setHeadline] = useState('PROMO CETAK SPESIAL');
  const [subtext, setSubtext] = useState('Spanduk · Stiker · Kartu Nama · Jersey');
  const [footer, setFooter] = useState('in.torma Studio · Singkawang · WA 0896-1760-7952');
  const [fontScale, setFontScale] = useState(1);
  const [showGuides, setShowGuides] = useState(true);
  const [stampUrl, setStampUrl] = useState('');
  const [stampPos, setStampPos] = useState<StampPos>('top-right');
  const [stampScale, setStampScale] = useState(0.28);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  const format = FORMATS.find((f) => f.id === formatId) ?? FORMATS[0];
  const theme = BG_THEMES.find((t) => t.id === themeId) ?? BG_THEMES[0];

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

    // 1. Background gradient
    const grad = ctx.createLinearGradient(0, 0, format.w, format.h);
    grad.addColorStop(0, theme.c1);
    grad.addColorStop(1, theme.c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, format.w, format.h);

    // 2. Subtle geometric accent ring
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = Math.max(4, format.w * 0.012);
    ctx.beginPath();
    ctx.arc(format.w * 0.88, format.h * 0.18, Math.min(format.w, format.h) * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. Headline, subtext & footer
    const base = Math.min(format.w, format.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const headSize = Math.round(base * 0.088 * fontScale);
    ctx.fillStyle = theme.text;
    ctx.font = `900 ${headSize}px Arial, sans-serif`;
    ctx.fillText(headline || ' ', format.w / 2, format.h * 0.43, format.w * 0.84);

    // Accent bar
    ctx.fillStyle = theme.accent;
    const barW = Math.round(format.w * 0.18);
    const barH = Math.max(6, Math.round(base * 0.01));
    ctx.fillRect((format.w - barW) / 2, format.h * 0.52, barW, barH);

    const subSize = Math.round(base * 0.036 * fontScale);
    ctx.fillStyle = theme.text;
    ctx.globalAlpha = 0.86;
    ctx.font = `600 ${subSize}px Arial, sans-serif`;
    ctx.fillText(subtext || ' ', format.w / 2, format.h * 0.6, format.w * 0.84);
    ctx.globalAlpha = 1;

    const footSize = Math.max(18, Math.round(base * 0.024));
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${footSize}px monospace`;
    ctx.fillText(footer || ' ', format.w / 2, format.h * 0.88, format.w * 0.88);

    // 4. Optional PNG Stamp overlay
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
      }
      ctx.drawImage(loadedImg, x, y, targetW, targetH);
    }

    // 5. Optional Safe Area guide overlay (preview only — excluded on export!)
    if (showGuides) {
      const safePad = Math.round(Math.min(format.w, format.h) * 0.05);
      ctx.save();
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = Math.max(2, Math.round(base * 0.003));
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(safePad, safePad, format.w - safePad * 2, format.h - safePad * 2);
      ctx.restore();
    }
  }, [format, theme, headline, subtext, footer, fontScale, showGuides, loadedImg, stampPos, stampScale]);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Temporarily render without guides if enabled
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

  const resetAll = () => {
    setFormatId(FORMATS[0].id);
    setThemeId(BG_THEMES[0].id);
    setHeadline('PROMO CETAK SPESIAL');
    setSubtext('Spanduk · Stiker · Kartu Nama · Jersey');
    setFooter('in.torma Studio · Singkawang · WA 0896-1760-7952');
    setFontScale(1);
    setStampUrl('');
    setStampPos('top-right');
    setStampScale(0.28);
    setShowGuides(true);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
      {/* Controls */}
      <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Kanvas Cepat (Native)</h3>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[11px] hover:bg-[var(--surface-hover)]"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Ukuran Kanvas</p>
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormatId(f.id)}
                className={`min-h-9 cursor-pointer rounded-md border px-2.5 text-[11px] ${
                  formatId === f.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Tema Warna</p>
          <div className="flex flex-wrap gap-1.5">
            {BG_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] ${
                  themeId === t.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="size-2.5 rounded-full border border-white/20" style={{ backgroundColor: t.accent }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="block text-[11px] text-[var(--text-muted)]">
            Judul Utama
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--text-muted)]">
            Subjudul
            <input
              value={subtext}
              onChange={(e) => setSubtext(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--text-muted)]">
            Footer / Kontak
            <input
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--text-muted)]">
            Skala Teks ({Math.round(fontScale * 100)}%)
            <input
              type="range"
              min="0.6"
              max="1.5"
              step="0.05"
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--accent)]"
            />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Tempel Stiker / PNG ({assets.length})</p>
          <div className="grid max-h-36 grid-cols-4 gap-1.5 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2">
            <button
              type="button"
              onClick={() => setStampUrl('')}
              className={`min-h-12 cursor-pointer rounded border px-1 text-[10px] ${
                !stampUrl ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-muted)]'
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
                  stampUrl === a.url ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)] bg-[#141418]'
                }`}
              >
                <img src={a.url} alt={a.title} className="max-h-10 max-w-full object-contain" />
              </button>
            ))}
          </div>
          {stampUrl && (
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
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <label className="mt-1 block w-full text-[10px] text-[var(--text-muted)]">
                Ukuran Stiker ({Math.round(stampScale * 100)}%)
                <input
                  type="range"
                  min="0.12"
                  max="0.55"
                  step="0.02"
                  value={stampScale}
                  onChange={(e) => setStampScale(Number(e.target.value))}
                  className="mt-0.5 w-full accent-[var(--accent)]"
                />
              </label>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={showGuides}
            onChange={(e) => setShowGuides(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          Tampilkan garis area aman (otomatis disembunyikan saat ekspor)
        </label>

        <button
          type="button"
          onClick={handleExportPng}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
        >
          <Download className="size-4" aria-hidden="true" />
          Ekspor PNG ({format.w}×{format.h} px)
        </button>
      </section>

      {/* Live Preview Canvas */}
      <section className="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[#0b0b0e] p-4 sm:p-6">
        <p className="mb-3 font-mono text-[11px] text-[var(--text-muted)]">
          Pratinjau Live · {format.w} × {format.h} px · 100% Lokal di Browser
        </p>
        <div className="flex max-h-[68vh] w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-black/50 p-2">
          <canvas
            ref={canvasRef}
            className="max-h-[64vh] max-w-full rounded object-contain shadow-2xl"
          />
        </div>
      </section>
    </div>
  );
}
