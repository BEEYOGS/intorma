import { DownloadDialog } from "@/components/DownloadDialog";
import { InstallNavButton } from "@/components/PWA";
import { TopBar } from "@/components/TopBar";
import {
  fallbackRelease,
  formatAssetSize,
  pickInstallerAssets,
  type Release,
  type ReleaseAsset,
} from "@/lib/download-releases";
import { CheckCircle2, Clock3, Download, ExternalLink, Monitor, Smartphone } from "lucide-react";

export const metadata = { title: "Download aplikasi", robots: { index: false } };

const RELEASES_URL = "https://github.com/BEEYOGS/intorma/releases";

/** Kunci cache berubah tiap 5 menit supaya aset rilis baru tidak tersangkut di Data Cache lama. */
function releasesApi() {
  const bucket = Math.floor(Date.now() / (5 * 60 * 1000));
  return `https://api.github.com/repos/BEEYOGS/intorma/releases?per_page=20&t=${bucket}`;
}

async function getReleases(): Promise<Release[]> {
  try {
    const token = process.env.GITHUB_TOKEN?.trim();
    const res = await fetch(releasesApi(), {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "in.torma-download-page",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as Release[]) : [];
  } catch {
    return [];
  }
}

function AssetButton({ asset, label }: { asset: ReleaseAsset; label: string }) {
  const size = formatAssetSize(asset.size);
  const checksum = asset.digest?.replace(/^sha256:/i, "") ?? "";
  return (
    <a
      href={asset.browser_download_url}
      download={asset.name}
      target="_blank"
      rel="noopener noreferrer"
      title={checksum ? `SHA-256: ${checksum}` : undefined}
      className="btn btn-primary min-h-12 px-4 text-base sm:min-h-10 sm:text-sm"
    >
      <Download aria-hidden className="size-4" />
      {label}
      {size && <span className="text-xs font-normal text-white/70">{size}</span>}
    </a>
  );
}

function MissingAsset({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-12 items-center gap-2 rounded-tag-sm border border-line bg-white/[0.02] px-3.5 py-2.5 text-sm text-mute">
      <Clock3 aria-hidden className="size-4" /> {label} tidak tersedia
    </span>
  );
}

export default async function DownloadPage() {
  const picked = pickInstallerAssets(await getReleases());
  // Fallback deterministik mengisi aset yang hilang tanpa menyembunyikan yang lain.
  const fallback = pickInstallerAssets([fallbackRelease()]);
  const assets = {
    exe: picked.exe ?? fallback.exe,
    msi: picked.msi ?? fallback.msi,
    apk: picked.apk ?? fallback.apk,
  };
  const version = picked.version || fallback.version;
  const releaseUrl = picked.htmlUrl || fallback.htmlUrl || RELEASES_URL;
  const apkDebug = Boolean(assets.apk && /debug/i.test(assets.apk.name));

  return (
    <div className="animate-in">
      <TopBar />
      <div className="wrap py-10 sm:py-16">
        <div data-motion-stagger className="flex flex-wrap items-end justify-between gap-5">
          <div data-motion="reveal-left" className="min-w-0">
            <p className="eyebrow mb-2">Aplikasi</p>
            <h1 className="display text-3xl sm:text-4xl mb-3">Download in.torma</h1>
            <p className="max-w-2xl text-sm leading-6 text-[var(--text-2)]">
              Pilih cara pasang yang paling nyaman. Web app bisa dipasang langsung dari browser;
              installer native tersedia untuk Windows dan Android.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="tag">Versi {version || "terbaru"}</span>
              <a
                href={releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tag hover:border-accent/50 hover:text-ink"
              >
                Catatan rilis
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </div>
          </div>
          <div data-motion="reveal-right">
            <DownloadDialog version={version} htmlUrl={releaseUrl} assets={assets} />
          </div>
        </div>

        <div data-motion-stagger className="mt-8 grid gap-4 sm:grid-cols-2">
          <div data-motion="reveal" className="card card-lift flex flex-col p-5">
            <div className="mb-3 flex items-center gap-3">
              <Monitor aria-hidden className="size-5 text-accent" />
              <p className="font-semibold">Desktop (Windows)</p>
            </div>
            <p className="mb-5 text-sm leading-6 text-[var(--text-2)]">
              Installer native untuk Windows 10/11. Pilih <span className="text-ink">.exe</span> untuk
              pemasangan cepat atau <span className="text-ink">.msi</span> untuk deploy terkelola.
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {assets.exe ? (
                <AssetButton asset={assets.exe} label="Unduh .exe" />
              ) : (
                <MissingAsset label=".exe" />
              )}
              {assets.msi ? (
                <AssetButton asset={assets.msi} label="Unduh .msi" />
              ) : (
                <MissingAsset label=".msi" />
              )}
              {(!assets.exe || !assets.msi) && (
                <a href={releaseUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost min-h-12 px-4 text-sm">
                  <ExternalLink aria-hidden className="size-4" /> Buka halaman rilis
                </a>
              )}
            </div>
          </div>

          <div data-motion="reveal" className="card card-lift flex flex-col p-5">
            <div className="mb-3 flex items-center gap-3">
              <Smartphone aria-hidden className="size-5 text-accent" />
              <p className="font-semibold">Android (.apk)</p>
            </div>
            <p className="mb-5 text-sm leading-6 text-[var(--text-2)]">
              Pasang langsung di Android. Izinkan pemasangan dari sumber tidak dikenal saat diminta.
              {apkDebug && (
                <span className="mt-2 block text-xs text-[var(--text-2)]">
                  Aset rilis saat ini berlabel debug (debug-signed). Untuk distribusi luas, tunggu aset
                  berlabel release.
                </span>
              )}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {assets.apk ? (
                <AssetButton asset={assets.apk} label={apkDebug ? "Unduh APK (debug)" : "Unduh APK"} />
              ) : (
                <>
                  <MissingAsset label="APK" />
                  <a href={releaseUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost min-h-12 px-4 text-sm">
                    <ExternalLink aria-hidden className="size-4" /> Halaman rilis
                  </a>
                </>
              )}
            </div>
          </div>

          <div data-motion="reveal-scale" className="card p-5 sm:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-semibold">Pasang dari browser (PWA)</p>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-2)]">
                  Tidak perlu download file. Buka situs di Chrome/Edge/Safari, lalu ketuk tombol
                  <span className="font-medium text-ink"> Install aplikasi</span> di header/menu.
                  Tidak ada popup otomatis; penolakan disimpan 30 hari dan pilihan “Nanti” 7 hari.
                </p>
                <ul className="mt-4 grid gap-2 text-sm text-[var(--text-2)] sm:grid-cols-2">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 aria-hidden className="size-4 text-accent" /> Ringan, tanpa update manual
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 aria-hidden className="size-4 text-accent" /> Nota & status pesanan tetap sinkron
                  </li>
                </ul>
              </div>
              <span className="tag">Direkomendasikan</span>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <InstallNavButton
                className="btn btn-primary min-h-12 px-4 text-base sm:min-h-10 sm:text-sm"
                label="Install dari browser"
                iconClassName="size-4"
              />
              <a href="/install" className="btn btn-ghost min-h-12 px-4 text-base sm:min-h-10 sm:text-sm">
                Lihat panduan pasang
              </a>
            </div>
          </div>
        </div>

        <p className="mt-6 text-xs leading-5 text-mute">
          Catatan: installer Windows dan APK dibangun otomatis dari tag rilis. Jika tombol belum aktif,
          buka halaman rilis lalu unduh aset terbaru.
        </p>
      </div>
    </div>
  );
}
