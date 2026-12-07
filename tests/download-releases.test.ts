import assert from "node:assert/strict";
import test from "node:test";
import {
  FALLBACK_ASSETS,
  fallbackRelease,
  formatAssetSize,
  pickInstallerAssets,
  versionValue,
  type Release,
} from "../src/lib/download-releases";

function release(tag: string, names: string[], overrides: Partial<Release> = {}): Release {
  return {
    tag_name: tag,
    html_url: `https://github.com/BEEYOGS/intorma/releases/tag/${tag}`,
    published_at: "2026-11-01T00:00:00Z",
    assets: names.map((name) => ({
      name,
      browser_download_url: `https://github.com/BEEYOGS/intorma/releases/download/${tag}/${name}`,
    })),
    ...overrides,
  };
}

test("memilih aset terbaru per ekstensi dari seluruh rilis stabil", () => {
  const picked = pickInstallerAssets([
    release("v1.0.2", ["in.torma_1.0.2_x64-setup.exe", "in.torma_1.0.2_x64_en-US.msi"]),
    release("v1.0.4", ["in.torma_1.0.4_x64-setup.exe"]),
    release("v1.0.3", ["in.torma_1.0.3_x64_en-US.msi", "in.torma-1.0.3-release.apk"]),
  ]);

  assert.match(picked.exe?.browser_download_url ?? "", /v1\.0\.4\/.*\.exe$/);
  assert.match(picked.msi?.browser_download_url ?? "", /v1\.0\.3\/.*\.msi$/);
  assert.match(picked.apk?.browser_download_url ?? "", /v1\.0\.3\/.*\.apk$/);
  assert.equal(picked.version, "v1.0.4");
});

test("ekstensi dikenali dari pathname meski ada query/hash", () => {
  const picked = pickInstallerAssets([
    {
      ...release("v1.0.3", []),
      assets: [
        {
          name: "setup.EXE?raw=1",
          browser_download_url: "https://github.com/org/repo/releases/download/v1.0.3/setup.EXE?download=1#top",
        },
        {
          name: "app.msi",
          browser_download_url: "https://github.com/org/repo/releases/download/v1.0.3/app.msi?download=1",
        },
        {
          name: "app.apk",
          browser_download_url: "https://github.com/org/repo/releases/download/v1.0.3/app.apk#section",
        },
      ],
    },
  ]);

  assert.ok(picked.exe);
  assert.ok(picked.msi);
  assert.ok(picked.apk);
  assert.match(picked.exe?.browser_download_url ?? "", /setup\.EXE\?download=1#top$/);
});

test("rilis draft dan prerelease tidak mengalahkan rilis stabil", () => {
  const picked = pickInstallerAssets([
    release("v9.0.0", ["future.exe", "future.msi", "future.apk"], { prerelease: true }),
    release("v8.0.0", ["draft.exe", "draft.msi", "draft.apk"], { draft: true }),
    release("v1.0.3", ["stable.exe", "stable.msi", "stable.apk"]),
  ]);

  assert.equal(picked.exe?.name, "stable.exe");
  assert.equal(picked.msi?.name, "stable.msi");
  assert.equal(picked.apk?.name, "stable.apk");
});

test("ekstensi huruf campuran tetap dikenali", () => {
  const picked = pickInstallerAssets([
    release("v1.0.3", ["setup.ExE", "app.MSI", "in.torma-1.0.3-Release.ApK"]),
  ]);
  assert.equal(picked.exe?.name, "setup.ExE");
  assert.equal(picked.msi?.name, "app.MSI");
  assert.equal(picked.apk?.name, "in.torma-1.0.3-Release.ApK");
});

test("fallback lengkap dan memakai URL rilis v1.0.3 yang deterministik", () => {
  const fallback = fallbackRelease();
  const picked = pickInstallerAssets([fallback]);

  assert.equal(fallback.tag_name, "v1.0.3");
  assert.equal(FALLBACK_ASSETS.apk.name, "in.torma-1.0.3-release.apk");
  assert.equal(
    picked.apk?.browser_download_url,
    "https://github.com/BEEYOGS/intorma/releases/download/v1.0.3/in.torma-1.0.3-release.apk",
  );
  assert.equal(
    picked.exe?.browser_download_url,
    "https://github.com/BEEYOGS/intorma/releases/download/v1.0.3/in.torma_1.0.2_x64-setup.exe",
  );
  assert.equal(
    picked.msi?.browser_download_url,
    "https://github.com/BEEYOGS/intorma/releases/download/v1.0.3/in.torma_1.0.2_x64_en-US.msi",
  );
  assert.ok(picked.exe && picked.msi && picked.apk);
});

test("versionValue membandingkan versi secara numerik dan menoleransi suffix", () => {
  assert.equal(versionValue("v1.0.3"), 1_000_000_000 + 3_000 + 500);
  assert.equal(versionValue("1.0.3"), versionValue("v1.0.3"));
  assert.ok(versionValue("v1.0.10") > versionValue("v1.0.9"));
  assert.ok(versionValue("v1.0.3") > versionValue("v1.0.2"));
  assert.ok(versionValue("v1.0.3") > versionValue("v1.0.3-rc.2"));
  assert.ok(versionValue("v1.0.3-rc.2") > versionValue("v1.0.2"));
  assert.equal(versionValue("tidak-ada-versi"), 0);
});

test("formatAssetSize tidak mengarang ukuran", () => {
  assert.equal(formatAssetSize(undefined), "");
  assert.equal(formatAssetSize(0), "");
  assert.equal(formatAssetSize(1024 * 1024), "1.0 MB");
  assert.equal(formatAssetSize(512), "512 B");
});
