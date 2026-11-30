"use client";

import { Download, ExternalLink, X } from "lucide-react";
import { useMemo, useState } from "react";
import { MobileSheet } from "@/components/MobileSheet";
import { SelectMenu, type SelectMenuOption } from "@/components/SelectMenu";
import { formatAssetSize, type ReleaseAsset } from "@/lib/download-releases";

type Platform = "exe" | "msi" | "apk";

const PLATFORMS: Platform[] = ["exe", "msi", "apk"];
const FALLBACK_RELEASES_URL = "https://github.com/BEEYOGS/intorma/releases";

/** Popup pemilih installer + alur pasang. Semua tautan aset berasal dari props server. */
export function DownloadDialog({
  version,
  htmlUrl,
  assets,
}: {
  version: string;
  htmlUrl: string;
  assets: {
    exe?: ReleaseAsset;
    msi?: ReleaseAsset;
    apk?: ReleaseAsset;
  };
}) {
  const [open, setOpen] = useState(false);
  const firstAvailable = useMemo(
    () => PLATFORMS.find((platform) => Boolean(assets[platform]?.browser_download_url)) ?? "exe",
    [assets],
  );
  const [platform, setPlatform] = useState<Platform>(firstAvailable);
  const asset = assets[platform];
  const releaseUrl = htmlUrl || FALLBACK_RELEASES_URL;
  const digest = asset?.digest?.replace(/^sha256:/i, "") ?? "";
  const size = formatAssetSize(asset?.size);

  const options = useMemo<SelectMenuOption[]>(
    () => [
      {
        value: "exe",
        label: "Windows (.exe)",
        description: assets.exe ? `${assets.exe.name} · installer mandiri` : "Tidak tersedia di rilis ini",
      },
      {
        value: "msi",
        label: "Windows (.msi)",
        description: assets.msi ? `${assets.msi.name} · paket terkelola` : "Tidak tersedia di rilis ini",
      },
      {
        value: "apk",
        label: "Android (.apk)",
        description: assets.apk ? `${assets.apk.name} · sideload Android` : "Tidak tersedia di rilis ini",
      },
    ],
    [assets.exe, assets.msi, assets.apk],
  );

  const steps =
    platform === "apk"
      ? [
          "Unduh APK dari tombol di atas, lalu buka file tersebut di perangkat Android.",
          "Izinkan pemasangan dari sumber tidak dikenal saat Android meminta persetujuan.",
          "Pasang aplikasi, lalu buka in.torma dari layar utama.",
        ]
      : [
          `Unduh installer ${platform === "msi" ? ".msi" : ".exe"} dari tombol di atas.`,
          "Jalankan installer dan ikuti petunjuk yang muncul di layar.",
          'Jika SmartScreen muncul, pilih "More info" lalu "Run anyway". Installer ditandatangani sendiri (CN=in.torma), jadi peringatan itu wajar.',
        ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn min-h-12 bg-accent px-5 text-base text-white hover:border-accent-deep hover:bg-accent-deep"
      >
        Pilih &amp; unduh
        <Download aria-hidden className="size-4" />
      </button>

      <MobileSheet
        open={open}
        onClose={() => setOpen(false)}
        side="right"
        titleId="download-dialog-title"
        descriptionId="download-dialog-description"
        initialFocusSelector="#download-platform"
        header={
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 pb-4 pt-3 sm:px-5">
            <div className="min-w-0">
              <p className="eyebrow">Installer · {version || "rilis terbaru"}</p>
              <h2 id="download-dialog-title" className="mt-1 text-xl font-semibold tracking-tight">
                Unduh in.torma
              </h2>
              <p id="download-dialog-description" className="mt-1 text-sm leading-5 text-mute">
                Pilih platform, lalu ikuti langkah pasang yang sesuai.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup dialog unduhan"
              className="grid size-12 shrink-0 place-items-center rounded-tag-sm text-ink/50 transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <SelectMenu
            id="download-platform"
            label="Platform"
            value={platform}
            onChange={(value) => setPlatform(value as Platform)}
            options={options}
          />

          <div>
            {asset?.browser_download_url ? (
              <a
                href={asset.browser_download_url}
                download={asset.name}
                target="_blank"
                rel="noopener noreferrer"
                className="btn flex min-h-12 w-full bg-accent px-4 text-base text-white hover:border-accent-deep hover:bg-accent-deep"
                title={digest ? `SHA-256: ${digest}` : undefined}
              >
                <Download aria-hidden className="size-4" />
                Unduh langsung
                {size && <span className="text-xs font-normal text-white/80">{size}</span>}
              </a>
            ) : (
              <div className="rounded-tag-sm border border-line bg-white/[0.02] px-3.5 py-3 text-sm text-mute">
                Aset installer untuk platform ini tidak tersedia di rilis yang ditemukan.
              </div>
            )}

            <p className="mt-2 break-all text-xs leading-5 text-mute">
              {digest ? `SHA-256: ${digest.slice(0, 16)}…` : "SHA-256 tidak tersedia di metadata aset ini."}
              {size ? ` · ${size}` : ""}
            </p>
            {!asset?.browser_download_url && (
              <a
                href={releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost mt-2 min-h-12 w-full px-4 text-sm"
              >
                Buka halaman rilis
                <ExternalLink aria-hidden className="size-4" />
              </a>
            )}
          </div>

          <section aria-labelledby="download-steps-title">
            <h3 id="download-steps-title" className="text-sm font-semibold text-ink">
              Langkah pemasangan
            </h3>
            <ol className="mt-3 space-y-3">
              {steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-6 text-[var(--text-2)]">
                  <span
                    aria-hidden
                    className="grid size-6 shrink-0 place-items-center rounded-tag-sm border border-accent/40 bg-accent/[0.08] text-xs font-semibold text-accent-strong"
                  >
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <p className="rounded-tag-sm border border-line bg-white/[0.02] px-3.5 py-3 text-xs leading-5 text-mute">
            Web/PWA tidak perlu file installer. Pasang dari browser memakai tombol
            <span className="font-medium text-ink"> Install dari browser</span> di halaman ini, atau baca{" "}
            <a href="/install" className="text-accent-strong underline underline-offset-2">
              panduan pasang
            </a>
            .
          </p>
        </div>
      </MobileSheet>
    </>
  );
}
