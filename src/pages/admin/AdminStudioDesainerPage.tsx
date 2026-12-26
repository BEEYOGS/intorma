import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  LayoutGrid,
  Palette,
  RefreshCw,
  Search,
  Sparkles,
  Wrench,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { BrandAppIcon } from '../../components/admin/BrandAppIcon';
import { MockupProdukComposer } from '../../components/admin/MockupProdukComposer';
import { QuickCanvasComposer } from '../../components/admin/QuickCanvasComposer';
import { AppLink } from '../../lib/router';
import { copyText } from '../../lib/clipboard';
import {
  assessPrintDpi,
  buildCanvasSpecSvg,
  buildWindowsProtocolReg,
  computeDesignerCanvas,
  DESIGNER_APPS,
  DESIGNER_CANVAS_PRESETS,
  DESIGNER_SEARCH_CHIPS,
  DESIGNER_SEARCH_ENGINES,
  DESKTOP_DESIGN_APPS,
  generateDesignerPalette,
  INTERNAL_STUDIO_TOOLS,
  isAllowedEmbedUrl,
  type AppCategory,
} from '../../lib/designer-engine';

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

type StudioTab = 'browser' | 'composer' | 'mockup' | 'tools' | 'engine' | 'assets';
type ViewportMode = 'full' | 'tablet' | 'mobile';

export function AdminStudioDesainerPage() {
  const [tab, setTab] = useState<StudioTab>('browser');

  // Browser in App
  const embeddableApps = useMemo(() => DESIGNER_APPS.filter((a) => a.embeddable), []);
  const [activeAppId, setActiveAppId] = useState('svgomg');
  const [frameKey, setFrameKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [viewport, setViewport] = useState<ViewportMode>('full');
  const [splitDrawer, setSplitDrawer] = useState<'none' | 'assets' | 'palette'>('none');

  // Google & Multi-Engine Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchEngineId, setSearchEngineId] = useState('google');
  const [showRegConfig, setShowRegConfig] = useState(false);
  const [customExePaths, setCustomExePaths] = useState<Record<string, string>>({});
  const [preprintChecks, setPreprintChecks] = useState<Record<string, boolean>>({});

  const activeSearchEngine = useMemo(
    () => DESIGNER_SEARCH_ENGINES.find((e) => e.id === searchEngineId) ?? DESIGNER_SEARCH_ENGINES[0],
    [searchEngineId],
  );

  const runWebSearch = (overrideQuery?: string, overrideEngineId?: string) => {
    const q = (overrideQuery ?? searchQuery).trim() || 'badge promo png transparent';
    const eng =
      DESIGNER_SEARCH_ENGINES.find((e) => e.id === (overrideEngineId ?? searchEngineId)) ??
      DESIGNER_SEARCH_ENGINES[0];
    window.open(eng.buildUrl(q), '_blank', 'noopener,noreferrer');
  };

  const downloadWindowsReg = () => {
    const content = buildWindowsProtocolReg(customExePaths);
    const blob = new Blob([content], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'intorma-desktop-apps.reg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeApp = useMemo(
    () => embeddableApps.find((a) => a.id === activeAppId) ?? embeddableApps[0],
    [embeddableApps, activeAppId],
  );
  const canEmbed = activeApp ? isAllowedEmbedUrl(activeApp.url) : false;

  // All Tools filter
  const [appCategory, setAppCategory] = useState<'Semua' | AppCategory>('Semua');
  const [toolSearch, setToolSearch] = useState('');
  const filteredApps = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    return DESIGNER_APPS.filter((a) => {
      if (appCategory !== 'Semua' && a.category !== appCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.tagline.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [appCategory, toolSearch]);

  // Designer Engine
  const [presetId, setPresetId] = useState(DESIGNER_CANVAS_PRESETS[0].id);
  const [widthCm, setWidthCm] = useState(String(DESIGNER_CANVAS_PRESETS[0].widthCm));
  const [heightCm, setHeightCm] = useState(String(DESIGNER_CANVAS_PRESETS[0].heightCm));
  const [bleedMm, setBleedMm] = useState(String(DESIGNER_CANVAS_PRESETS[0].bleedMm));
  const [safeMm, setSafeMm] = useState(String(DESIGNER_CANVAS_PRESETS[0].safeMm));
  const [dpi, setDpi] = useState(String(DESIGNER_CANVAS_PRESETS[0].recommendedDpi));
  const [baseHex, setBaseHex] = useState('#f97316');
  const [copiedText, setCopiedText] = useState('');

  // PNG Asset library
  const [pngAssets, setPngAssets] = useState<PngAssetItem[]>([]);
  const [assetCategory, setAssetCategory] = useState('Semua');
  const [assetQuery, setAssetQuery] = useState('');

  useEffect(() => {
    fetch('/assets/designer-png/manifest.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: PngAssetItem[]) => {
        if (Array.isArray(list)) setPngAssets(list);
      })
      .catch(() => undefined);
  }, []);

  const filteredAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    return pngAssets.filter((a) => {
      if (assetCategory !== 'Semua' && a.category !== assetCategory) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.category.toLowerCase().includes(q);
    });
  }, [pngAssets, assetCategory, assetQuery]);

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

  const dpiCheck = useMemo(
    () => assessPrintDpi(Number(widthCm) || 1, Number(dpi) || 300),
    [widthCm, dpi],
  );

  const palette = useMemo(() => generateDesignerPalette(baseHex), [baseHex]);

  const copyValue = async (text: string) => {
    const res = await copyText(text);
    if (res.ok) {
      setCopiedText(text);
      window.setTimeout(() => setCopiedText(''), 1500);
    }
  };

  const downloadSpecSvg = () => {
    const presetLabel = DESIGNER_CANVAS_PRESETS.find((p) => p.id === presetId)?.label ?? 'Custom';
    const svg = buildCanvasSpecSvg({
      label: presetLabel,
      widthCm: Number(widthCm) || 1,
      heightCm: Number(heightCm) || 1,
      bleedMm: Number(bleedMm) || 0,
      safeMm: Number(safeMm) || 0,
      dpi: Number(dpi) || 300,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `template-${presetId}-${canvas.canvasWidthCm}x${canvas.canvasHeightCm}cm.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const frameWidthClass =
    viewport === 'mobile' ? 'mx-auto w-[390px] max-w-full' : viewport === 'tablet' ? 'mx-auto w-[768px] max-w-full' : 'w-full';

  return (
    <AdminShell active="studio-desainer" title="Studio Desainer">
      <div className="space-y-5">
        {/* Hero Header + Primary Mode Tabs */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)] dark:bg-[#0a0a0d] p-4 sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/70 to-transparent"
          />
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
              <Sparkles className="size-3.5" aria-hidden="true" />
              All-in-One Creative Workspace
            </p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              Studio Desainer in.torma
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Browser-in-app open source, peluncur {DESIGNER_APPS.length} app + {INTERNAL_STUDIO_TOOLS.length} tools studio, Designer Engine (bleed/DPI/CMYK), &amp; {pngAssets.length} aset PNG CC0 lokal.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'browser', label: 'Search & App PC' },
              { id: 'composer', label: 'Kanvas Mini' },
              { id: 'mockup', label: 'Mockup Produk' },
              { id: 'tools', label: `All Tools (${DESIGNER_APPS.length + INTERNAL_STUDIO_TOOLS.length})` },
              { id: 'engine', label: 'Designer Engine' },
              { id: 'assets', label: `Aset PNG (${pngAssets.length})` },
            ] as Array<{ id: StudioTab; label: string }>).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-11 cursor-pointer rounded-lg rounded-bl-none border px-3.5 text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg)] dark:bg-white/[0.02] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. BROWSER IN APP */}
        {tab === 'browser' && (
          <div className="space-y-4">
            {/* Google Search & Asset Finder Bar */}
            <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Google &amp; Asset Search Hub
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Ketik kata kunci sekali lalu cari langsung di Google, Google PNG Transparan, SVG Repo, Unsplash, Pexels, Pinterest, atau Google Fonts.
                  </p>
                </div>
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono text-[10px] text-[var(--text-muted)]">
                  Google memblokir iframe — dibuka cepat di tab baru
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runWebSearch();
                }}
                className="flex flex-wrap gap-2"
              >
                <label className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari di Google / PNG / SVG / Mockup / Font (mis. badge promo png)..."
                    className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Cari di {activeSearchEngine.label}
                </button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {DESIGNER_SEARCH_ENGINES.map((eng) => (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      setSearchEngineId(eng.id);
                      if (searchQuery.trim()) runWebSearch(searchQuery, eng.id);
                    }}
                    title={eng.hint}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-[11px] font-medium transition-colors ${
                      searchEngineId === eng.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <BrandAppIcon id={eng.id} className="size-5 rounded-md" />
                    {eng.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Cepat:</span>
                {DESIGNER_SEARCH_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setSearchQuery(chip);
                      runWebSearch(chip, 'google_png');
                    }}
                    className="min-h-8 cursor-pointer rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </section>

            {/* Quick Desktop PC App Icons Strip */}
            <section className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Buka App Desktop di PC Desainer (1-Klik)
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Klik ikon untuk membuka langsung aplikasi di PC (Figma/Canva/VS Code native; Photoshop/Illustrator/CorelDRAW/InDesign/Inkscape aktif setelah 1× jalankan file <code>.reg</code>).
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowRegConfig((v) => !v)}
                    className="min-h-9 cursor-pointer rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-[11px] font-medium hover:bg-[var(--surface-hover)]"
                  >
                    {showRegConfig ? 'Tutup Path .exe' : 'Atur Path .exe'}
                  </button>
                  <button
                    type="button"
                    onClick={downloadWindowsReg}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-[11px] font-semibold text-[var(--accent-on-soft)]"
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    Download Setup Windows (.reg)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                {DESKTOP_DESIGN_APPS.map((app) => (
                  <a
                    key={app.id}
                    href={app.protocol}
                    title={`${app.name} — ${app.note}`}
                    className="group flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-center transition-all hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-lg"
                  >
                    <BrandAppIcon id={app.id} className="size-11" />
                    <span className="truncate text-[11px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                      {app.name.replace('Adobe ', '').replace(' Desktop', '')}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] ${
                        app.nativeProtocol
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-zinc-500/15 text-[var(--text-muted)]'
                      }`}
                    >
                      {app.nativeProtocol ? 'Auto' : 'Perlu .reg'}
                    </span>
                  </a>
                ))}
              </div>

              {showRegConfig && (
                <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                  {DESKTOP_DESIGN_APPS.filter((a) => !a.nativeProtocol).map((app) => (
                    <label key={app.id} className="text-[11px] text-[var(--text-muted)]">
                      {app.name} (<code>{app.protocol}</code>)
                      <input
                        value={customExePaths[app.id] ?? app.defaultExePath}
                        title={customExePaths[app.id] ?? app.defaultExePath}
                        onChange={(e) =>
                          setCustomExePaths((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        className="mt-1 min-h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 font-mono text-[11px] text-[var(--text-primary)]"
                      />
                    </label>
                  ))}
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Setelah menyesuaikan lokasi file <code>.exe</code> sesuai PC desainer, klik <strong>Download Setup Windows (.reg)</strong> lalu klik 2× file tersebut untuk mengaktifkan auto-launch dari browser.
                  </p>
                </div>
              )}
            </section>

            {/* Embedded Tool Viewer (Default: SVGOMG) */}
            <section className={`overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] ${expanded ? 'fixed inset-2 z-[120] flex flex-col shadow-2xl' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] p-2.5 sm:p-3">
              <div className="flex flex-wrap gap-1.5">
                {embeddableApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setActiveAppId(app.id);
                      setFrameKey((k) => k + 1);
                    }}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium transition-colors ${
                      activeAppId === app.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <BrandAppIcon id={app.id} className="size-5 rounded-md" />
                    {app.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="hidden items-center overflow-hidden rounded-md border border-[var(--border)] sm:inline-flex">
                  {([
                    { id: 'full', label: 'Full' },
                    { id: 'tablet', label: '768' },
                    { id: 'mobile', label: '390' },
                  ] as Array<{ id: ViewportMode; label: string }>).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewport(v.id)}
                      className={`min-h-9 cursor-pointer px-2.5 font-mono text-[11px] ${
                        viewport === v.id ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSplitDrawer((d) => (d === 'assets' ? 'none' : 'assets'))}
                  className={`min-h-10 cursor-pointer rounded-md border px-2.5 text-xs ${
                    splitDrawer === 'assets'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  Panel PNG
                </button>
                <button
                  type="button"
                  onClick={() => setSplitDrawer((d) => (d === 'palette' ? 'none' : 'palette'))}
                  className={`min-h-10 cursor-pointer rounded-md border px-2.5 text-xs ${
                    splitDrawer === 'palette'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  Panel Warna
                </button>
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
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs hover:bg-[var(--surface-hover)]"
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

            <div className={`flex min-h-[500px] bg-black ${expanded ? 'flex-1' : 'h-[68vh]'}`}>
              <div className="min-w-0 flex-1 overflow-auto bg-[#0b0b0e]">
                <div className={`h-full ${frameWidthClass}`}>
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
                      <p>Aplikasi ini tidak mengizinkan embed iframe langsung.</p>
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
              </div>

              {splitDrawer !== 'none' && (
                <aside className="hidden w-72 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg)] md:flex">
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
                    <p className="text-xs font-semibold">
                      {splitDrawer === 'assets' ? 'Aset PNG Cepat' : 'Palet CMYK Cepat'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSplitDrawer('none')}
                      className="cursor-pointer text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3">
                    {splitDrawer === 'assets' ? (
                      <div className="grid grid-cols-2 gap-2">
                        {pngAssets.map((a) => (
                          <a
                            key={a.file}
                            href={a.url}
                            download={a.file}
                            title={`Unduh ${a.title}`}
                            className="flex flex-col items-center gap-1 rounded-md border border-[var(--border)] bg-[#141418] p-2 hover:border-[var(--accent)]"
                          >
                            <img src={a.url} alt={a.title} className="h-14 w-full object-contain" />
                            <span className="truncate text-[10px] text-[var(--text-secondary)]">{a.title}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <input
                          value={baseHex}
                          onChange={(e) => setBaseHex(e.target.value)}
                          className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs"
                          aria-label="HEX dasar"
                        />
                        {palette.map((sw) => (
                          <button
                            key={sw.role}
                            type="button"
                            onClick={() => void copyValue(sw.hex)}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-md border border-[var(--border)] p-2 text-left hover:border-[var(--accent)]"
                          >
                            <span className="size-7 shrink-0 rounded" style={{ backgroundColor: sw.hex }} />
                            <div className="min-w-0 flex-1 text-[10px]">
                              <p className="font-semibold">{sw.role}</p>
                              <p className="font-mono text-[var(--accent)]">{copiedText === sw.hex ? 'Tersalin!' : sw.hex}</p>
                              <p className="font-mono text-[var(--text-muted)]">{sw.cmykLabel}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>
          </section>
          </div>
        )}

        {/* 1B. NATIVE QUICK CANVAS COMPOSER */}
        {tab === 'composer' && <QuickCanvasComposer assets={pngAssets} />}

        {/* 1C. CLIENT PROOF PRODUCT MOCKUP GENERATOR */}
        {tab === 'mockup' && <MockupProdukComposer assets={pngAssets} />}

        {/* 2. ALL TOOLS IN APP (Built-in + Open Source Launcher) */}
        {tab === 'tools' && (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Wrench className="size-4 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold">Tools Internal in.torma ({INTERNAL_STUDIO_TOOLS.length})</h3>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {INTERNAL_STUDIO_TOOLS.map((tool) => (
                  <AppLink
                    key={tool.id}
                    href={tool.href}
                    className="group flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 transition-colors hover:border-[var(--accent)]"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                          {tool.label}
                        </span>
                        <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          {tool.badge}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">{tool.description}</p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[var(--accent)]">Buka tool →</span>
                  </AppLink>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="size-4 text-[var(--accent)]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">Aplikasi Open-Source &amp; Gratis ({filteredApps.length})</h3>
                </div>
                <label className="relative min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                  <input
                    value={toolSearch}
                    onChange={(e) => setToolSearch(e.target.value)}
                    placeholder="Cari aplikasi desain..."
                    className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['Semua', 'Raster', 'Vektor', 'Diagram', 'Warna', 'Foto', 'Font', 'Utilitas'] as Array<'Semua' | AppCategory>).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAppCategory(cat)}
                    className={`min-h-10 cursor-pointer rounded-full border px-3.5 text-xs font-medium ${
                      appCategory === cat
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredApps.map((app) => (
                  <article key={app.id} className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
                          <BrandAppIcon id={app.id} className="size-8 rounded-lg" />
                          {app.name}
                        </span>
                        <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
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
          </div>
        )}

        {/* 3. DEDICATED DESIGNER ENGINE */}
        {tab === 'engine' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Palette className="size-4 text-[var(--accent)]" aria-hidden="true" />
                  <h3 className="text-base font-semibold">Canvas, Bleed &amp; Pixel DPI Engine</h3>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    dpiCheck.status === 'Bagus'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                      : dpiCheck.status === 'Cukup'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
                  }`}
                >
                  DPI {dpiCheck.status}
                </span>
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
              <p className="text-xs text-[var(--text-muted)]">{dpiCheck.note}</p>
              <button
                type="button"
                onClick={downloadSpecSvg}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
              >
                <Download className="size-4" aria-hidden="true" />
                Unduh Template Kanvas SVG (Bleed + Safe Area)
              </button>
            </section>

            <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold">Color Harmony + CMYK Engine</h3>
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
                    onClick={() => void copyValue(sw.hex)}
                    className="cursor-pointer overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] text-left transition-colors hover:border-[var(--accent)]"
                  >
                    <div className="h-14 w-full" style={{ backgroundColor: sw.hex }} />
                    <div className="space-y-0.5 p-2.5 text-[10px]">
                      <p className="font-semibold text-[var(--text-primary)]">{sw.role}</p>
                      <p className="inline-flex items-center gap-1 font-mono text-[var(--accent)]">
                        <Copy className="size-3" aria-hidden="true" />
                        {copiedText === sw.hex ? 'Tersalin!' : sw.hex}
                      </p>
                      <p className="font-mono text-[var(--text-muted)]">{sw.cmykLabel}</p>
                      <p className="text-[var(--text-muted)]">Kontras gelap {sw.contrastOnDark}:1</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Pre-Print Quality Checklist */}
            <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 sm:p-6 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">Checklist Siap Cetak (Pre-Print QC)</h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Pastikan 6 poin ini beres sebelum kirim file ke mesin produksi atau ACC klien.
                  </p>
                </div>
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
                  {Object.values(preprintChecks).filter(Boolean).length}/6 selesai
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { id: 'cmyk', title: 'Mode Warna CMYK', desc: 'Dokumen cetak memakai CMYK (bukan RGB neon).' },
                  { id: 'bleed', title: 'Bleed ≥ 3 mm', desc: 'Background penuh sampai garis lebih potong.' },
                  { id: 'safe', title: 'Area Aman Teks', desc: 'Teks & logo penting jauh dari tepi potong.' },
                  { id: 'curves', title: 'Font Convert Curves', desc: 'Semua font sudah di-outline agar tidak berubah.' },
                  { id: 'dpi', title: 'Resolusi DPI Cukup', desc: '300 DPI cetak kecil, 72–120 DPI spanduk besar.' },
                  { id: 'export', title: 'Ekspor PDF / TIFF', desc: 'Format produksi siap RIP + crop mark bila perlu.' },
                ].map((item) => (
                  <label
                    key={item.id}
                    className={`flex min-h-16 cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                      preprintChecks[item.id]
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(preprintChecks[item.id])}
                      onChange={(e) =>
                        setPreprintChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))
                      }
                      className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--text-primary)]">{item.title}</span>
                      <span className="block text-[11px] text-[var(--text-muted)]">{item.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* 4. OPEN-SOURCE TRANSPARENT PNG ASSET LIBRARY */}
        {tab === 'assets' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-muted)]">
                Seluruh aset PNG transparan dibuat lokal secara open-source (<strong>CC0</strong>), bebas royalti untuk kebutuhan cetak &amp; promosi.
              </p>
              <label className="relative min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                <input
                  value={assetQuery}
                  onChange={(e) => setAssetQuery(e.target.value)}
                  placeholder="Cari aset PNG..."
                  className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pl-8 pr-3 text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Semua', 'Label', 'Stamp', 'Ribbon', 'Frame'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAssetCategory(cat)}
                  className={`min-h-10 cursor-pointer rounded-full border px-3.5 text-xs font-medium ${
                    assetCategory === cat
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredAssets.map((asset) => (
                <article key={asset.file} className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]">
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
    </AdminShell>
  );
}
