import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Palette } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { calculateBleedGuide } from '../../lib/bleed-guide';
import { scaleProportional } from '../../lib/aspect-ratio';
import { recommendedBannerFontCm } from '../../lib/font-readability';

export function PanduanDesainPage() {
  const [srcW, setSrcW] = useState('1920');
  const [srcH, setSrcH] = useState('1080');
  const [tgtW, setTgtW] = useState('300');
  const [distM, setDistM] = useState('10');
  const [trimW, setTrimW] = useState('9');
  const [trimH, setTrimH] = useState('5.5');

  const ratio = useMemo(
    () => scaleProportional({ sourceWidth: Number(srcW) || 1, sourceHeight: Number(srcH) || 1, targetWidth: Number(tgtW) || 1 }),
    [srcW, srcH, tgtW],
  );
  const font = useMemo(() => recommendedBannerFontCm(Number(distM) || 1), [distM]);
  const bleed = useMemo(
    () => calculateBleedGuide({ trimWidthCm: Number(trimW) || 1, trimHeightCm: Number(trimH) || 1, bleedMm: 3, safeMm: 5 }),
    [trimW, trimH],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Palette className="size-3.5" aria-hidden="true" />
            Panduan file siap cetak
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Panduan Desain Anti-Terpotong &amp; Proporsional</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Gunakan alat bantu ini agar spanduk, kartu nama, brosur, dan stiker Anda tidak gepeng, tidak buram, dan teks tetap terbaca dari jauh.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">1. Cek Rasio Spanduk (Anti-Gepeng)</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Lebar File
                <input type="number" min={1} value={srcW} onChange={(e) => setSrcW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Tinggi File
                <input type="number" min={1} value={srcH} onChange={(e) => setSrcH(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Lebar Cetak (cm)
                <input type="number" min={1} value={tgtW} onChange={(e) => setTgtW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
            <div className="rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
              <p className="text-xs tabular-nums text-[var(--v2-text-faint)]">Rasio {ratio.ratioLabel}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                Tinggi Ideal: {ratio.targetHeight} cm
              </p>
            </div>
          </div>

          <div className="oc-card space-y-4 p-6">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">2. Tinggi Huruf Jarak Baca</h2>
            <label className="block text-xs text-[var(--v2-text-faint)]">
              Perkiraan Jarak Pembaca dari Spanduk (meter)
              <input type="number" min={1} value={distM} onChange={(e) => setDistM(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
            </label>
            <div className="grid grid-cols-3 gap-2 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-center font-mono text-sm">
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Min Isi</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-base)]">{font.minBodyCm} cm</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Min Judul</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-base)]">{font.minHeadingCm} cm</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--v2-text-faint)]">Ideal</p>
                <p className="mt-1 font-semibold tabular-nums text-[var(--v2-text-accent)]">{font.idealHeadingCm} cm</p>
              </div>
            </div>
          </div>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">3. Ukuran Lebih Potong (Bleed 3 mm)</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Lebar Jadi (cm)
                <input type="number" min={1} step="0.1" value={trimW} onChange={(e) => setTrimW(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Tinggi Jadi (cm)
                <input type="number" min={1} step="0.1" value={trimH} onChange={(e) => setTrimH(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
            </div>
          </div>
          <div className="flex flex-col justify-center rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5 text-sm">
            <p className="text-xs text-[var(--v2-text-faint)]">Buat kanvas desain Anda berukuran:</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {bleed.canvasWidthCm} × {bleed.canvasHeightCm} cm
            </p>
            <p className="mt-1 text-xs text-[var(--v2-text-muted)]">
              Letakkan teks &amp; logo penting di dalam area aman <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">{bleed.safeWidthCm} × {bleed.safeHeightCm} cm</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/preflight"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Cek Resolusi (DPI) File
          </AppLink>
          <AppLink
            href="/order"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Langsung Upload &amp; Pesan
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
