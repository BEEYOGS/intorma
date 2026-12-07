/** Utilitas murni untuk memilih aset installer dari daftar rilis GitHub. */

export type InstallerKind = "exe" | "msi" | "apk";

export type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size?: number;
  digest?: string;
};

export type Release = {
  tag_name: string;
  html_url: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets: ReleaseAsset[];
};

export type PickedInstallers = {
  exe?: ReleaseAsset;
  msi?: ReleaseAsset;
  apk?: ReleaseAsset;
  version: string;
  htmlUrl: string;
};

const INSTALLER_KINDS: InstallerKind[] = ["exe", "msi", "apk"];
const RELEASES_URL = "https://github.com/BEEYOGS/intorma/releases";
const FALLBACK_TAG = "v1.0.3";

/** URL deterministik untuk aset rilis v1.0.3 bila GitHub API tidak tersedia. */
export const FALLBACK_ASSETS: Record<InstallerKind, ReleaseAsset> = {
  exe: {
    name: "in.torma_1.0.2_x64-setup.exe",
    browser_download_url: `${RELEASES_URL}/download/${FALLBACK_TAG}/in.torma_1.0.2_x64-setup.exe`,
  },
  msi: {
    name: "in.torma_1.0.2_x64_en-US.msi",
    browser_download_url: `${RELEASES_URL}/download/${FALLBACK_TAG}/in.torma_1.0.2_x64_en-US.msi`,
  },
  apk: {
    name: "in.torma-1.0.3-release.apk",
    browser_download_url: `${RELEASES_URL}/download/${FALLBACK_TAG}/in.torma-1.0.3-release.apk`,
  },
};

export function fallbackRelease(): Release {
  return {
    tag_name: FALLBACK_TAG,
    html_url: `${RELEASES_URL}/tag/${FALLBACK_TAG}`,
    assets: INSTALLER_KINDS.map((kind) => ({ ...FALLBACK_ASSETS[kind] })),
  };
}

/**
 * Bandingkan tag secara numerik: `v1.0.3`, `1.0.3`, `1.0.3-rc.2`, dan
 * `release-1.0.3` semua dikenali. Rilis stabil selalu lebih tinggi daripada
 * prerelease dengan nomor patch yang sama.
 */
export function versionValue(tag: string): number {
  if (typeof tag !== "string") return 0;
  const match = tag.trim().match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return 0;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3] ?? 0);
  if (![major, minor, patch].every(Number.isFinite)) return 0;

  const suffix = tag.trim().slice((match.index ?? 0) + match[0].length).replace(/^[._+-]+/, "");
  const base = major * 1_000_000_000 + minor * 1_000_000 + patch * 1_000;
  if (!suffix) return base + 500;

  // Prerelease tetap terurut menurut angka di suffix, tetapi di bawah rilis stabil.
  const suffixNumber = Number(suffix.match(/(\d+)/)?.[1] ?? 0);
  return base + 10 + Math.min(Number.isFinite(suffixNumber) ? suffixNumber : 0, 89);
}

/** Deteksi ekstensi dari path URL (abaikan query/hash), dengan nama sebagai cadangan. */
function assetKind(asset: ReleaseAsset): InstallerKind | null {
  const candidates = [asset?.browser_download_url, asset?.name];
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate) continue;
    const path = candidate.split(/[?#]/, 1)[0].toLowerCase();
    const extension = path.match(/\.(exe|msi|apk)$/)?.[1];
    if (extension) return extension as InstallerKind;
  }
  return null;
}

function isStable(release: Release): boolean {
  if (!release || release.draft || release.prerelease) return false;
  if (typeof release.tag_name !== "string" || !release.tag_name.trim()) return false;
  // Beberapa workflow menandai prerelease lewat tag saja.
  return !/[-._](alpha|beta|rc|pre|preview|dev|nightly|canary)\d*/i.test(release.tag_name);
}

type Candidate = {
  asset: ReleaseAsset;
  version: number;
  published: number;
  tag: string;
  htmlUrl: string;
};

/** Pilih aset terbaru per ekstensi dari semua rilis stabil yang diberikan. */
export function pickInstallerAssets(releases: Release[] | null | undefined): PickedInstallers {
  const chosen: Partial<Record<InstallerKind, Candidate>> = {};

  for (const release of Array.isArray(releases) ? releases : []) {
    if (!isStable(release) || !Array.isArray(release.assets)) continue;
    const version = versionValue(release.tag_name);
    if (version <= 0) continue;
    const publishedRaw = Date.parse(release.published_at ?? "");
    const published = Number.isFinite(publishedRaw) ? publishedRaw : 0;

    for (const asset of release.assets) {
      if (!asset || typeof asset.browser_download_url !== "string" || !asset.browser_download_url.trim()) {
        continue;
      }
      const kind = assetKind(asset);
      if (!kind) continue;

      const previous = chosen[kind];
      const newer =
        !previous ||
        version > previous.version ||
        (version === previous.version && published > previous.published);
      if (newer) {
        chosen[kind] = {
          asset,
          version,
          published,
          tag: release.tag_name,
          htmlUrl: release.html_url,
        };
      }
    }
  }

  const newest = Object.values(chosen).sort((a, b) =>
    b.version - a.version || b.published - a.published,
  )[0];

  return {
    exe: chosen.exe?.asset,
    msi: chosen.msi?.asset,
    apk: chosen.apk?.asset,
    version: newest?.tag ?? "",
    htmlUrl: newest?.htmlUrl ?? "",
  };
}

/** Ukuran aset untuk tampilan; tidak mengarang angka bila GitHub tidak mengirim size. */
export function formatAssetSize(size?: number | null): string {
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) return "";
  const units: Array<[string, number]> = [
    ["GB", 1024 ** 3],
    ["MB", 1024 ** 2],
    ["KB", 1024],
  ];
  for (const [label, factor] of units) {
    if (size >= factor) return `${(size / factor).toFixed(1)} ${label}`;
  }
  return `${Math.round(size)} B`;
}
