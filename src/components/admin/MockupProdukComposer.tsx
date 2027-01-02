import React, { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Sparkles, Upload } from '../ui/d2-icons';
import type { ComposerAsset } from './QuickCanvasComposer';

type MockupType = 'kaos' | 'mug' | 'paperbag' | 'spanduk' | 'kartunama';

const MOCKUP_TYPES: readonly { id: MockupType; label: string; hint: string }[] = [
  { id: 'kaos', label: 'Kaos', hint: 'DTF / Sablon' },
  { id: 'mug', label: 'Mug', hint: 'Sublimasi' },
  { id: 'paperbag', label: 'Paper Bag', hint: 'Kemasan' },
  { id: 'spanduk', label: 'Spanduk', hint: 'Outdoor' },
  { id: 'kartunama', label: 'Kartu Nama', hint: 'Offset 9×5.5' },
];

const PRODUCT_COLORS = [
  { id: 'black', label: 'Hitam', hex: '#18181b', shade: '#09090b', light: '#3f3f46' },
  { id: 'white', label: 'Putih', hex: '#f4f4f5', shade: '#d4d4d8', light: '#ffffff' },
  { id: 'navy', label: 'Navy', hex: '#1e293b', shade: '#0f172a', light: '#334155' },
  { id: 'maroon', label: 'Maroon', hex: '#7f1d1d', shade: '#450a0a', light: '#991b1b' },
  { id: 'kraft', label: 'Kraft', hex: '#b08968', shade: '#7f5539', light: '#ddb892' },
  { id: 'orange', label: 'Oranye', hex: '#ea580c', shade: '#9a3412', light: '#fb923c' },
] as const;

export function MockupProdukComposer({ assets }: { assets: readonly ComposerAsset[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [type, setType] = useState<MockupType>('kaos');
  const [colorId, setColorId] = useState<string>('black');
  const [logoUrl, setLogoUrl] = useState(assets[0]?.url ?? '/assets/designer-png/badge-promo.png');
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoScale, setLogoScale] = useState(0.32);
  const [logoOffsetY, setLogoOffsetY] = useState(0);
  const [logoOpacity, setLogoOpacity] = useState(0.95);
  const [multiplyBlend, setMultiplyBlend] = useState(false);
  const [watermark, setWatermark] = useState(true);
  const [clientNote, setClientNote] = useState('ACC PROOF · in.torma Studio');

  const prodColor = PRODUCT_COLORS.find((c) => c.id === colorId) ?? PRODUCT_COLORS[0];

  useEffect(() => {
    if (!logoUrl) {
      setLogoImg(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLogoImg(img);
    img.onerror = () => setLogoImg(null);
    img.src = logoUrl;
  }, [logoUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1080;
    const H = 1080;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Studio backdrop lighting
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.42, 80, W * 0.5, H * 0.5, W * 0.72);
    bgGrad.addColorStop(0, '#27272a');
    bgGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle studio floor shadow
    const drawShadow = (cx: number, cy: number, rx: number, ry: number, alpha = 0.45) => {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Default print anchor region
    let printCx = W * 0.5;
    let printCy = H * 0.5;
    let printMaxW = 360;

    if (type === 'kaos') {
      drawShadow(540, 895, 240, 26, 0.45);
      // T-Shirt silhouette
      const shirtGrad = ctx.createLinearGradient(230, 170, 850, 880);
      shirtGrad.addColorStop(0, prodColor.light);
      shirtGrad.addColorStop(0.5, prodColor.hex);
      shirtGrad.addColorStop(1, prodColor.shade);
      ctx.fillStyle = shirtGrad;
      ctx.beginPath();
      ctx.moveTo(410, 195);
      ctx.quadraticCurveTo(540, 260, 670, 195); // neckline
      ctx.lineTo(800, 235); // right shoulder
      ctx.lineTo(935, 390); // right sleeve outer
      ctx.lineTo(815, 485); // right sleeve cuff
      ctx.lineTo(755, 405); // right armpit
      ctx.lineTo(755, 865); // right hem
      ctx.quadraticCurveTo(540, 890, 325, 865); // bottom hem
      ctx.lineTo(325, 405); // left armpit
      ctx.lineTo(265, 485); // left sleeve cuff
      ctx.lineTo(145, 390); // left sleeve outer
      ctx.lineTo(280, 235); // left shoulder
      ctx.closePath();
      ctx.fill();

      // Collar rib
      ctx.strokeStyle = prodColor.shade;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(410, 195);
      ctx.quadraticCurveTo(540, 270, 670, 195);
      ctx.stroke();

      // Soft vertical fabric folds
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(395, 410);
      ctx.quadraticCurveTo(375, 640, 390, 865);
      ctx.moveTo(690, 410);
      ctx.quadraticCurveTo(705, 640, 690, 865);
      ctx.stroke();
      ctx.restore();

      printCx = 540;
      printCy = 470;
      printMaxW = 340;
    } else if (type === 'mug') {
      drawShadow(520, 775, 210, 28, 0.5);
      // Handle
      ctx.save();
      ctx.strokeStyle = prodColor.hex;
      ctx.lineWidth = 42;
      ctx.beginPath();
      ctx.arc(715, 515, 118, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = prodColor.shade;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(715, 515, 138, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();

      // Cylinder body
      const mugGrad = ctx.createLinearGradient(290, 0, 730, 0);
      mugGrad.addColorStop(0, prodColor.shade);
      mugGrad.addColorStop(0.28, prodColor.light);
      mugGrad.addColorStop(0.65, prodColor.hex);
      mugGrad.addColorStop(1, prodColor.shade);
      ctx.fillStyle = mugGrad;
      ctx.beginPath();
      ctx.roundRect(290, 285, 440, 480, [26, 26, 52, 52]);
      ctx.fill();

      // Inner rim oval
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.ellipse(510, 290, 218, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = prodColor.light;
      ctx.lineWidth = 8;
      ctx.stroke();

      printCx = 510;
      printCy = 525;
      printMaxW = 290;
    } else if (type === 'paperbag') {
      drawShadow(540, 880, 250, 28, 0.5);
      // Rope handles
      ctx.strokeStyle = '#d4d4d8';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(540, 280, 105, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Bag front face
      const bagGrad = ctx.createLinearGradient(290, 270, 790, 860);
      bagGrad.addColorStop(0, prodColor.light);
      bagGrad.addColorStop(0.55, prodColor.hex);
      bagGrad.addColorStop(1, prodColor.shade);
      ctx.fillStyle = bagGrad;
      ctx.beginPath();
      ctx.roundRect(295, 275, 490, 595, 10);
      ctx.fill();

      // Top fold crease
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(295, 325);
      ctx.lineTo(785, 325);
      ctx.stroke();

      // Eyelets
      for (const ex of [435, 645]) {
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(ex, 305, 11, 0, Math.PI * 2);
        ctx.fill();
      }

      printCx = 540;
      printCy = 590;
      printMaxW = 340;
    } else if (type === 'spanduk') {
      drawShadow(540, 735, 420, 24, 0.48);
      const banGrad = ctx.createLinearGradient(95, 340, 985, 700);
      banGrad.addColorStop(0, prodColor.light);
      banGrad.addColorStop(0.5, prodColor.hex);
      banGrad.addColorStop(1, prodColor.shade);
      ctx.fillStyle = banGrad;
      ctx.beginPath();
      ctx.roundRect(95, 345, 890, 360, 12);
      ctx.fill();

      // Hem border
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 4;
      ctx.strokeRect(112, 362, 856, 326);

      // Metal eyelets (mata ayam)
      const eyelets = [125, 332, 540, 748, 955];
      for (const ex of eyelets) {
        for (const ey of [375, 675]) {
          ctx.fillStyle = '#a1a1aa';
          ctx.beginPath();
          ctx.arc(ex, ey, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      printCx = 540;
      printCy = 525;
      printMaxW = 540;
    } else if (type === 'kartunama') {
      drawShadow(540, 745, 320, 30, 0.55);
      ctx.save();
      ctx.translate(540, 520);
      ctx.rotate(-0.06);
      const cardGrad = ctx.createLinearGradient(-350, -215, 350, 215);
      cardGrad.addColorStop(0, prodColor.light);
      cardGrad.addColorStop(0.55, prodColor.hex);
      cardGrad.addColorStop(1, prodColor.shade);
      ctx.fillStyle = cardGrad;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 45;
      ctx.shadowOffsetY = 20;
      ctx.beginPath();
      ctx.roundRect(-350, -215, 700, 430, 20);
      ctx.fill();
      ctx.restore();

      printCx = 540;
      printCy = 520;
      printMaxW = 420;
    }

    // 2. Render uploaded logo / sticker onto product print zone
    if (logoImg) {
      const targetW = Math.round(printMaxW * (logoScale / 0.32));
      const targetH = Math.round((logoImg.height / Math.max(1, logoImg.width)) * targetW);
      const x = printCx - targetW / 2;
      const y = printCy - targetH / 2 + logoOffsetY * 140;
      ctx.save();
      ctx.globalAlpha = logoOpacity;
      if (multiplyBlend) ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(logoImg, x, y, targetW, targetH);
      ctx.restore();
    }

    // 3. Optional ACC proof watermark
    if (watermark) {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.35);
      ctx.font = '900 44px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(249,115,22,0.16)';
      ctx.fillText('DRAFT ACC · IN.TORMA', 0, -140);
      ctx.fillText('DRAFT ACC · IN.TORMA', 0, 140);
      ctx.restore();
    }

    // 4. Studio caption footer
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${clientNote} · ${MOCKUP_TYPES.find((m) => m.id === type)?.label.toUpperCase()}`, W / 2, 1020);
  }, [type, prodColor, logoImg, logoScale, logoOffsetY, logoOpacity, multiplyBlend, watermark, clientNote]);

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `mockup-${type}-${colorId}-intorma.png`;
    a.click();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
      {/* Controls */}
      <section className="space-y-4 rounded-xl border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Mockup Produk ACC Klien</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setType('kaos');
              setColorId('black');
              setLogoScale(0.32);
              setLogoOffsetY(0);
              setLogoOpacity(0.95);
              setMultiplyBlend(false);
              setWatermark(true);
            }}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 text-[11px] hover:bg-[var(--v2-bg-layer-02)]"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Pilih Produk</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {MOCKUP_TYPES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setType(m.id)}
                className={`min-h-12 cursor-pointer rounded-lg border px-2 py-1.5 text-center transition-colors ${
                  type === m.id
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]'
                }`}
              >
                <span className="block text-xs font-semibold">{m.label}</span>
                <span className="block font-mono text-[9px] opacity-75">{m.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--v2-text-muted)]">Warna Dasar Produk</p>
          <div className="flex flex-wrap gap-1.5">
            {PRODUCT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColorId(c.id)}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] ${
                  colorId === c.id
                    ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                }`}
              >
                <span className="size-3 rounded-full border border-white/25" style={{ backgroundColor: c.hex }} />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold">Logo / Desain Klien</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded border border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] px-2.5 text-[10px] font-semibold text-[var(--v2-text-base)]"
            >
              <Upload className="size-3" aria-hidden="true" />
              Upload Desain
            </button>
          </div>
          <div className="grid max-h-28 grid-cols-4 gap-1.5 overflow-y-auto pt-1">
            {assets.slice(0, 8).map((a) => (
              <button
                key={a.file}
                type="button"
                onClick={() => setLogoUrl(a.url)}
                title={a.title}
                className={`flex min-h-11 cursor-pointer items-center justify-center rounded border p-1 ${
                  logoUrl === a.url ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)]' : 'border-[var(--v2-border-base)] bg-[#141418]'
                }`}
              >
                <img src={a.url} alt={a.title} className="max-h-9 max-w-full object-contain" />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Ukuran Desain ({Math.round((logoScale / 0.32) * 100)}%)
            <input
              type="range"
              min="0.16"
              max="0.56"
              step="0.02"
              value={logoScale}
              onChange={(e) => setLogoScale(Number(e.target.value))}
              className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Geser Atas / Bawah
            <input
              type="range"
              min="-1"
              max="1"
              step="0.05"
              value={logoOffsetY}
              onChange={(e) => setLogoOffsetY(Number(e.target.value))}
              className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Opasitas ({Math.round(logoOpacity * 100)}%)
            <input
              type="range"
              min="0.3"
              max="1"
              step="0.05"
              value={logoOpacity}
              onChange={(e) => setLogoOpacity(Number(e.target.value))}
              className="mt-0.5 w-full accent-[var(--v2-bg-accent)]"
            />
          </label>
          <label className="block text-[11px] text-[var(--v2-text-muted)]">
            Label Footer Proof
            <input
              value={clientNote}
              onChange={(e) => setClientNote(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)]"
            />
          </label>
        </div>

        <div className="space-y-1.5 text-xs text-[var(--v2-text-muted)]">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={multiplyBlend}
              onChange={(e) => setMultiplyBlend(e.target.checked)}
              className="size-4 accent-[var(--v2-bg-accent)]"
            />
            Blend Multiply (realistis untuk bahan putih / kraft)
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={watermark}
              onChange={(e) => setWatermark(e.target.checked)}
              className="size-4 accent-[var(--v2-bg-accent)]"
            />
            Tampilkan Watermark DRAFT ACC
          </label>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--v2-bg-button-contrast)] px-4 text-xs font-semibold text-[var(--v2-text-inverse)]"
        >
          <Download className="size-4" aria-hidden="true" />
          Unduh Mockup PNG (Siap Kirim WA)
        </button>
      </section>

      {/* Sticky Preview */}
      <section className="flex flex-col items-center justify-start rounded-xl border border-[var(--v2-border-base)] bg-[#0b0b0e] p-4 sm:p-6 lg:sticky lg:top-20 lg:self-start">
        <div className="mb-3 flex w-full items-center justify-between font-mono text-[11px] text-[var(--v2-text-muted)]">
          <span>Mockup Proof · 1080 × 1080 px</span>
          <span>100% Lokal di Browser</span>
        </div>
        <div className="flex max-h-[72vh] w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-black/50 p-2">
          <canvas ref={canvasRef} className="max-h-[68vh] max-w-full rounded object-contain shadow-2xl" />
        </div>
      </section>
    </div>
  );
}
