'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, ExternalLink, Palette, RefreshCw, Sparkles } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import {
  computeDesignerCanvas,
  DESIGNER_APPS,
  DESIGNER_CANVAS_PRESETS,
  generateDesignerPalette,
  isAllowedEmbedUrl,
  type AppCategory,
} from '../../../src/lib/designer-engine';

interface PngAssetItem {
  file: string;
  url: string;
  title: string;
  category: string;
  width: number;
  height: number;
  bytes: number;
  license: string;
}

type StudioTab = 'browser' | 'launcher' | 'engine' | 'assets';

export default function AdminStudioDesainerPage() {
  const [tab, setTab] = useState<StudioTab>('browser');

  // Browser-in-App state
  const embeddableApps = useMemo(() => DESIGNER_APPS.filter((a) => a.embeddable), []);
  const [activeAppId, setActiveAppId] = useState(embeddableApps[0]?.id ?? 'photopea');
  const [frameKey, setFrameKey] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const activeApp = useMemo(
    () => embeddableApps.find((a) => a.id === activeAppId) ?? embeddableApps[0],
    [embeddableApps, activeAppId],
  );
  const canEmbed = activeApp ? isAllowedEmbedUrl(activeApp.url) : false;

  // Launcher filter
  const [appCategory, setAppCategory] = useState<'Semua' | AppCategory>('Semua');
  const filteredApps = useMemo(
    () => (appCategory === 'Semua' ? DESIGNER_APPS : DESIGNER_APPS.filter((a) => a.category === appCategory)),
    [appCategory],
  );

  // Designer Engine lab
  const [presetId, setPresetId] = useState(DESIGNER_CANVAS_PRESETS[0].id);
  const [widthCm, setWidthCm] = useState(String(DESIGNER_CANVAS_PRESETS[0].widthCm));
  const [heightCm, setHeightCm] = useState(String(DESIGNER_CANVAS_PRESETS[0].heightCm));
  const [bleedMm, setBleedMm] = useState(String(DESIGNER_CANVAS_PRESETS[0].bleedMm));
  const [safeMm, setSafeMm] = useState(String(DESIGNER_CANVAS_PRESETS[0].safeMm));
  const [dpi, setDpi] = useState(String(DESIGNER_CANVAS_PRESETS[0].recommendedDpi));
  const [baseHex, setBaseHex] = useState('#f97316');
  const [copiedHex, setCopiedHex] = useState('');

  // Local Open-Source PNG Assets
  const [pngAssets, setPngAssets] = useState<PngAssetItem[]>([]);

  useEffect(() => {
    fetch('/assets/designer-png/manifest.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: PngAssetItem[]) => {
        if (Array.isArray(list)) setPngAssets(list);
      })
      .catch(() => undefined);
  }, []);

  const applyPreset = (id: string) => {
    const p = DESIGNER_CANVAS_PRESETS.find((item) => item.id === id);
    if (!p) return;
    setPresetId(id);
    setWidthCm(String(p.widthCm));
    setHeightCm(String(p.heightCm));
    setBleedMm(String(p.bleedMm));
    setSafeMm(String(p.safeMm));
    setDpi(String(p.recommendedDpi));
  };

  const canvas = useMemo(
    () =>
      computeDesignerCanvas({
        widthCm: Number(widthCm) || 1,
        heightCm: Number(heightCm) || 1,
        bleedMm: Number(bleedMm) || 0,
        safeMm: Number(safeMm) || 0,
        dpi: Number(dpi) || 300,
      }),
    [widthCm, heightCm, bleedMm, safeMm, dpi],
  );

  const palette = useMemo(() => generateDesignerPalette(baseHex), [baseHex]);

  const copyColor = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHex(text);
      window.setTimeout(() => setCopiedHex(''), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <NextAdminShell title="Studio Desainer">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
              <Sparkles className="size-3.5" aria-hidden="true" />
              All-in-One Creative Workspace
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">Studio Desainer in.torma</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Browser-in-app open source, peluncur aplikasi 1-klik, Designer Engine (kanvas/bleed/CMYK), &amp; aset PNG transparan siap pakai.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'browser', label: 'Browser in App' },
              { id: 'launcher', label: 'Semua App (12)' },
              { id: 'engine', label: 'Designer Engine' },
              { id: 'assets', label: `Aset PNG (${pngAssets.length})` },
            ] as Array<{ id: StudioTab; label: string }>).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-11 cursor-pointer rounded-md border px-3.5 text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. BROWSER IN APP */}
        {tab === 'browser' && (
          <section className={`card overflow-hidden ${expanded ? 'fixed inset-3 z-50 flex flex-col' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="flex flex-wrap gap-1.5">
                {embeddableApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setActiveAppId(app.id);
                      setFrameKey((k) => k + 1);
                    }}
                    className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors ${
                      activeAppId === app.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {app.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFrameKey((k) => k + 1)}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs hover:bg-[var(--surface-hover)]"
                  title="Muat ulang editor"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Reload
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="min-h-10 cursor-pointer rounded-md border border-[var(--border)] px-2.5 text-xs hover:bg-[var(--surface-hover)]"
                >
                  {expanded ? 'Keluar Full' : 'Perbesar'}
                </button>
                {activeApp && (
                  <a
                    href={activeApp.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center gap-1 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    Tab Baru
                  </a>
                )}
              </div>
            </div>
            {activeApp && (
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <span className="truncate">{activeApp.url}</span>
                <span className="shrink-0 pl-2">{activeApp.license}</span>
              </div>
            )}
            <div className={`relative w-full bg-black ${expanded ? 'flex-1' : 'h-[68vh] min-h-[480px]'}`}>
              {activeApp && canEmbed ? (
                <iframe
                  key={`${activeApp.id}-${frameKey}`}
                  src={activeApp.url}
                  title={`Browser in App — ${activeApp.name}`}
                  className="size-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-modals"
                  allow="clipboard-read; clipboard-write"
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-[var(--text-muted)]">
                  <p>Aplikasi ini tidak mengizinkan embed iframe langsung. Buka di tab baru untuk pengalaman penuh.</p>
                  {activeApp && (
                    <a
                      href={activeApp.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      Buka {activeApp.name}
                    </a>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 2. ONE-CLICK APP LAUNCHER */}
        {tab === 'launcher' && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(['Semua', 'Raster', 'Vektor', 'Diagram', 'Warna', 'Foto', 'Font', 'Utilitas'] as Array<'Semua' | AppCategory>).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAppCategory(cat)}
                  className={`min-h-10 cursor-pointer rounded-full border px-3.5 text-xs font-medium ${
                    appCategory === cat
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredApps.map((app) => (
                <article key={app.id} className="card flex flex-col justify-between gap-4 p-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold">
                        <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: app.accent }} />
                        {app.name}
                      </span>
                      <span className="rounded border border-[var(--border)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        {app.category}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{app.tagline}</p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">{app.license}</p>
                  </div>
                  <div className="flex gap-2">
                    {app.embeddable && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAppId(app.id);
                          setTab('browser');
                          setFrameKey((k) => k + 1);
                        }}
                        className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-on-soft)]"
                      >
                        Buka di App
                      </button>
                    )}
                    <a
                      href={app.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                      Buka
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 3. DEDICATED DESIGNER ENGINE */}
        {tab === 'engine' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card space-y-4 p-6">
              <div className="flex items-center gap-2">
                <Palette className="size-4 text-[var(--accent)]" aria-hidden="true" />
                <h2 className="text-base font-semibold">Canvas, Bleed &amp; Pixel DPI Engine</h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DESIGNER_CANVAS_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`min-h-10 cursor-pointer rounded-md border px-2.5 text-xs ${
                      presetId === p.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <label className="text-xs text-[var(--text-muted)]">Lebar (cm)<input type="number" step="0.1" value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Tinggi (cm)<input type="number" step="0.1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">DPI<input type="number" value={dpi} onChange={(e) => setDpi(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Bleed (mm)<input type="number" value={bleedMm} onChange={(e) => setBleedMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
                <label className="text-xs text-[var(--text-muted)]">Safe (mm)<input type="number" value={safeMm} onChange={(e) => setSafeMm(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs">
                <div>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Kanvas (+Bleed)</p>
                  <p className="mt-1 text-base font-semibold text-[var(--accent)]">{canvas.canvasWidthCm} × {canvas.canvasHeightCm} cm</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Resolusi Pixel</p>
                  <p className="mt-1 text-base font-semibold">{canvas.pixelWidth} × {canvas.pixelHeight} px</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Area Aman Teks</p>
                  <p className="mt-1 font-semibold">{canvas.safeWidthCm} × {canvas.safeHeightCm} cm</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Rasio</p>
                  <p className="mt-1 font-semibold">{canvas.aspectRatio}</p>
                </div>
              </div>
            </section>

            <section className="card space-y-4 p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Color Harmony + CMYK Engine</h2>
                <input
                  value={baseHex}
                  onChange={(e) => setBaseHex(e.target.value)}
                  aria-label="Warna dasar HEX"
                  className="min-h-10 w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {palette.map((sw) => (
                  <button
                    key={sw.role}
                    type="button"
                    onClick={() => void copyColor(sw.hex)}
                    className="cursor-pointer overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] text-left transition-colors hover:border-[var(--accent)]"
                  >
                    <div className="h-14 w-full" style={{ backgroundColor: sw.hex }} />
                    <div className="space-y-0.5 p-2.5 text-[10px]">
                      <p className="font-semibold text-[var(--text-primary)]">{sw.role}</p>
                      <p className="inline-flex items-center gap-1 font-mono text-[var(--accent)]">
                        <Copy className="size-3" aria-hidden="true" />
                        {copiedHex === sw.hex ? 'Tersalin!' : sw.hex}
                      </p>
                      <p className="font-mono text-[var(--text-muted)]">{sw.cmykLabel}</p>
                      <p className="text-[var(--text-muted)]">Kontras gelap {sw.contrastOnDark}:1</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 4. OPEN-SOURCE TRANSPARENT PNG ASSET LIBRARY */}
        {tab === 'assets' && (
          <section className="space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              Seluruh aset PNG transparan dibuat lokal secara open-source (**CC0**), bebas royalti untuk kebutuhan cetak &amp; promosi studio in.torma.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {pngAssets.map((asset) => (
                <article key={asset.file} className="card flex flex-col justify-between overflow-hidden">
                  <div
                    className="flex h-44 items-center justify-center p-4"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #1f1f23 25%, transparent 25%), linear-gradient(-45deg, #1f1f23 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1f1f23 75%), linear-gradient(-45deg, transparent 75%, #1f1f23 75%)',
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                      backgroundColor: '#121215',
                    }}
                  >
                    <img src={asset.url} alt={asset.title} className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="space-y-2 p-4">
                    <div>
                      <p className="text-sm font-semibold">{asset.title}</p>
                      <p className="font-mono text-[10px] text-[var(--text-muted)]">
                        {asset.width}×{asset.height} px · {Math.round(asset.bytes / 1024)} KB · {asset.category}
                      </p>
                    </div>
                    <a
                      href={asset.url}
                      download={asset.file}
                      className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Unduh PNG
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </NextAdminShell>
  );
}
