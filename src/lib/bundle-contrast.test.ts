/**
 * Penjaga kontras teks di atas permukaan berwarna dan label mikro kartu BCA.
 *
 * Opasitas lama `text-white/70`–`/85` pada kartu bundling hanya mencapai
 * 3.36–4.42:1 di atas Emerald Teal (#0f766e) dan Royal Blue (#3b5cf6) —
 * di bawah ambang WCAG AA 4.5:1 untuk teks normal. Tes ini menghitung rasio
 * kontras langsung dari CSS nyata (SPA & Next.js) agar regresi opasitas
 * langsung menggigit.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

type RGB = [number, number, number];

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

/*
 * Palet jewel-tone gelap (putaran "Studio Console"): luminansi keempat tema
 * disetarakan supaya kartu tidak menyilaukan di samping satu sama lain.
 * Royal Blue tetap yang paling terang karena kartu unggulan.
 */
const THEME_HEX: Record<string, string> = {
  'emerald-teal': '#0e5951',
  'royal-blue': '#3b5cf6',
  'royal-violet': '#5326c9',
  'crimson-rose': '#a60f30',
};

function hexToRgb(hex: string): RGB {
  const clean = hex.trim().replace('#', '');
  assert.match(clean, /^[0-9a-f]{6}$/i, `bukan hex: ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function composite(fg: RGB, alpha: number, bg: RGB): RGB {
  return fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha))) as RGB;
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function themeBackgrounds(css: string): Record<string, string> {
  const found: Record<string, string> = {};
  const re = /\.bundle-theme-([a-z-]+) \.bundle-stack-card\s*\{[^}]*?background:\s*(#[0-9a-fA-F]{6})/g;
  for (const m of css.matchAll(re)) found[m[1]] = m[2].toLowerCase();
  return found;
}

function inkAlpha(css: string, cls: string): number {
  const re = new RegExp(
    `\\.${cls}\\s*\\{\\s*color:\\s*rgba\\(\\s*255\\s*,\\s*255\\s*,\\s*255\\s*,\\s*([\\d.]+)\\s*\\)`,
  );
  const m = css.match(re);
  assert.ok(m, `token .${cls} tidak ditemukan`);
  return Number(m[1]);
}

for (const file of ['src/index.css', 'app/globals.css']) {
  test(`${file}: tinta kartu bundling memenuhi WCAG AA di keempat tema`, () => {
    const css = read(file);
    assert.deepEqual(themeBackgrounds(css), THEME_HEX);
    const soft = inkAlpha(css, 'on-color-ink-soft');
    const muted = inkAlpha(css, 'on-color-ink-muted');
    assert.ok(soft >= 0.95, `soft alpha ${soft} terlalu rendah`);
    assert.ok(muted >= 0.9, `muted alpha ${muted} terlalu rendah`);
    for (const [theme, hex] of Object.entries(THEME_HEX)) {
      const bg = hexToRgb(hex);
      const softRatio = contrast(composite([255, 255, 255], soft, bg), bg);
      const mutedRatio = contrast(composite([255, 255, 255], muted, bg), bg);
      assert.ok(softRatio >= 4.5, `${theme}: soft hanya ${softRatio.toFixed(2)}:1`);
      assert.ok(mutedRatio >= 4.5, `${theme}: muted hanya ${mutedRatio.toFixed(2)}:1`);
    }
  });
}

test('kartu bundling & StackedActionCard tidak memakai opasitas teks di bawah AA', () => {
  for (const file of [
    'src/components/ui/BundleShowcase.tsx',
    'app/paket/page.tsx',
    'src/components/ui/StackedActionCard.tsx',
    'app/page.tsx',
  ]) {
    const src = read(file);
    const matches = src.match(/text-white\/(?:45|50|70|75|80|85)\b/g) ?? [];
    assert.deepEqual(matches, [], `${file} memakai teks putih transparan yang gagal AA: ${matches.join(', ')}`);
  }
  for (const [name, file] of [
    ['BundleShowcase', 'src/components/ui/BundleShowcase.tsx'],
    ['app/paket', 'app/paket/page.tsx'],
  ] as const) {
    const src = read(file);
    assert.ok(src.includes('on-color-ink-soft'), `${name} harus memakai on-color-ink-soft`);
    assert.ok(src.includes('on-color-ink-muted'), `${name} harus memakai on-color-ink-muted`);
  }
  assert.ok(read('src/components/ui/StackedActionCard.tsx').includes('on-color-ink-soft'));
  assert.ok(read('app/page.tsx').includes('on-color-ink-soft'));
});

test('label mikro kartu BCA minimal 5,5:1 pada titik paling terang kartu depan', () => {
  const bca = read('src/components/ui/BcaBankCard.tsx');
  const css = read('src/index.css');
  const lightest = /linear-gradient\(148deg,\s*(#[0-9a-fA-F]{6})\s+0%/.exec(css);
  assert.ok(lightest, 'gradien kartu BCA tidak ditemukan');
  const bg = hexToRgb(lightest[1]);
  for (const cls of ['bca-kicker', 'bca-owner-label']) {
    const m = bca.match(new RegExp(`className="${cls} [^"]*text-white\\/(\\d+)`));
    assert.ok(m, `kelas ${cls} tidak ditemukan`);
    const alpha = Number(m[1]) / 100;
    const ratio = contrast(composite([255, 255, 255], alpha, bg), bg);
    assert.ok(ratio >= 5.5, `${cls}: ${ratio.toFixed(2)}:1 (text-white/${m[1]})`);
  }
});
