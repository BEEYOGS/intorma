/**
 * Penjaga palet aksen — Obsidian Geist Nyx v2 (OpenCode Console Dark).
 *
 * Sistem v2 sengaja meninggalkan jingga v1:
 *   - Tombol utama = permukaan kontras NETRAL (#dbdbdb -> #eeeeee) dengan tinta
 *     gelap #161616. `--accent` karena itu netral (#dbdbdb), bukan jingga.
 *   - Royal Blue (#3b5cf6) hanya untuk fokus, seleksi, dan kartu aksi bertumpuk.
 *   - Warna semantik memakai pasangan fg/bg/border v2 yang lolos WCAG AA.
 *
 * Tes ini membaca `src/index.css` sebagai sumber kebenaran, bukan menyalin nilai
 * token ke fixture terpisah. Kedua blok (`:root` dan `html.dark`) wajib identik
 * karena aplikasi kini dark-only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8');

/**
 * Ambil blok `:root { ... }` atau `html.dark { ... }` beserta token di dalamnya.
 * Dicari per-blok karena `--accent` muncul dua kali.
 */
function blok(selektor: string): Record<string, string> {
  const awal = css.indexOf(`${selektor} {`);
  assert.ok(awal >= 0, `blok ${selektor} tidak ditemukan di index.css`);
  const akhir = css.indexOf('\n}', awal);
  const isi = css.slice(awal, akhir);
  const hasil: Record<string, string> = {};
  for (const baris of isi.split('\n')) {
    const cocok = baris.match(/^\s*(--[a-z0-9-]+):\s*([^;]+);/i);
    if (cocok) hasil[cocok[1]] = cocok[2].trim();
  }
  return hasil;
}

const akar = blok(':root');
const gelap = blok('html.dark');

function hexKeRgb(hex: string): [number, number, number] {
  const bersih = hex.trim().replace('#', '');
  const penuh =
    bersih.length === 3
      ? bersih
          .split('')
          .map((c) => c + c)
          .join('')
      : bersih;
  assert.match(penuh, /^[0-9a-f]{6}$/i, `bukan warna hex: ${hex}`);
  return [
    parseInt(penuh.slice(0, 2), 16),
    parseInt(penuh.slice(2, 4), 16),
    parseInt(penuh.slice(4, 6), 16),
  ];
}

/** Kontras WCAG 2.x: (L1 + 0.05) / (L2 + 0.05). */
function kontras(a: string, b: string): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const lum = (hex: string) => {
    const [r, g, bb] = hexKeRgb(hex).map(lin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bb;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Chroma kasar: selisih kanal maksimum. Netral murni = 0. */
function chroma(hex: string): number {
  const [r, g, b] = hexKeRgb(hex);
  return Math.max(r, g, b) - Math.min(r, g, b);
}

for (const [nama, token] of [
  ['mode gelap', gelap],
  ['mode terang', akar],
] as const) {
  test(`${nama}: aksen adalah kontras netral v2 (#dbdbdb), bukan jingga`, () => {
    assert.equal(
      token['--accent'].toLowerCase(),
      '#dbdbdb',
      `--accent ${token['--accent']} harus #dbdbdb (permukaan kontras netral v2)`,
    );
    assert.equal(token['--on-accent'].toLowerCase(), '#161616');
    assert.equal(token['--accent-hover'].toLowerCase(), '#eeeeee');
    assert.ok(chroma(token['--accent']) === 0, '--accent v2 harus netral murni');
    /* Tidak boleh ada sisa jingga v1 di token aksen. */
    for (const jingga of ['#fe500d', '#f97316', '#ea580c', '#c2410c']) {
      assert.notEqual(token['--accent'].toLowerCase(), jingga);
    }
  });

  test(`${nama}: teks di atas aksen lolos WCAG AA 4.5:1`, () => {
    const rasio = kontras(token['--on-accent'], token['--accent']);
    assert.ok(
      rasio >= 4.5,
      `--on-accent ${token['--on-accent']} di atas --accent ${token['--accent']} hanya ${rasio.toFixed(2)}:1`,
    );
  });

  test(`${nama}: hover aksen berbeda dari aksen dan tetap terbaca`, () => {
    assert.notEqual(token['--accent-hover'], token['--accent']);
    assert.ok(
      kontras(token['--on-accent'], token['--accent-hover']) >= 4.5,
      `hover ${token['--accent-hover']} membuat teks tidak terbaca`,
    );
  });
}

test('kedua mode memakai token dark v2 yang identik (dark-only)', () => {
  for (const kunci of Object.keys(akar)) {
    if (!kunci.startsWith('--v2-') && !kunci.startsWith('--radius-')) continue;
    assert.equal(akar[kunci], gelap[kunci], `${kunci} berbeda antara :root dan html.dark`);
  }
  assert.equal(akar['--bg'], '#111111');
  assert.equal(gelap['--bg'], '#111111');
  assert.equal(akar['--bg-subtle'], '#080808');
  assert.equal(gelap['--bg-subtle'], '#080808');
});

test('Royal Blue v2 (#3b5cf6) lolos kontras dengan teks putih', () => {
  assert.equal(gelap['--v2-bg-accent'], '#3b5cf6');
  assert.equal(gelap['--v2-bg-accent-hover'], '#2c47c8');
  assert.ok(
    kontras('#ffffff', gelap['--v2-bg-accent']) >= 4.5,
    `teks putih di atas Royal Blue hanya ${kontras('#ffffff', gelap['--v2-bg-accent']).toFixed(2)}:1`,
  );
});

test('token semantik v2 memenuhi WCAG AA di atas latar masing-masing', () => {
  const pasangan: Array<[string, string, string]> = [
    ['success-fg', '--v2-success-fg', '--v2-success-bg'],
    ['warning-fg', '--v2-warning-fg', '--v2-warning-bg'],
    ['danger-fg', '--v2-danger-fg', '--v2-danger-bg'],
    ['info-fg', '--v2-info-fg', '--v2-info-bg'],
    ['text-base', '--v2-text-base', '--v2-bg-base'],
    ['text-muted', '--v2-text-muted', '--v2-bg-base'],
    ['text-faint', '--v2-text-faint', '--v2-bg-base'],
    ['text-accent', '--v2-text-accent', '--v2-bg-deep'],
  ];
  for (const [label, fg, bg] of pasangan) {
    const rasio = kontras(gelap[fg], gelap[bg]);
    assert.ok(rasio >= 4.5, `${label}: ${gelap[fg]} di atas ${gelap[bg]} hanya ${rasio.toFixed(2)}:1`);
  }
});

test('latar gelap tetap gelap — hitam tetap dasar', () => {
  for (const [nama, token] of [
    ['gelap', gelap],
    ['terang', akar],
  ] as const) {
    const [r, g, b] = hexKeRgb(token['--bg']);
    assert.ok(r < 30 && g < 30 && b < 30, `${nama}: --bg ${token['--bg']} bukan latar gelap`);
  }
});

test('kontras teks utama dipertahankan', () => {
  for (const [nama, token] of [
    ['gelap', gelap],
    ['terang', akar],
  ] as const) {
    const rasio = kontras(token['--text-primary'], token['--bg']);
    assert.ok(rasio >= 7, `${nama}: teks utama hanya ${rasio.toFixed(2)}:1`);
  }
});

/**
 * Tabel kontras SELURUH pasangan token, bukan hanya aksen.
 */
const PASANGAN_WAJIB: ReadonlyArray<[fg: string, bg: string, min: number]> = [
  ['--text-primary', '--bg', 7],
  ['--text-secondary', '--bg', 4.5],
  ['--text-muted', '--bg', 4.5],
  ['--on-accent', '--accent', 4.5],
  ['--on-status', '--success', 4.5],
  ['--on-status', '--danger', 4.5],
  ['--on-status', '--warning', 4.5],
  ['--on-status', '--info', 4.5],
  ['--success-fg', '--bg', 4.5],
  ['--danger-fg', '--bg', 4.5],
  ['--warning-fg', '--bg', 4.5],
  ['--info-fg', '--bg', 4.5],
];

for (const [nama, token] of [
  ['gelap', gelap],
  ['terang', akar],
] as const) {
  test(`mode ${nama}: setiap pasangan token teks/latar lolos WCAG AA`, () => {
    const gagal: string[] = [];
    for (const [fg, bg, min] of PASANGAN_WAJIB) {
      const warnaFg = token[fg];
      const warnaBg = token[bg];
      assert.ok(warnaFg, `${nama}: token ${fg} tidak ada`);
      assert.ok(warnaBg, `${nama}: token ${bg} tidak ada`);
      const rasio = kontras(warnaFg, warnaBg);
      if (rasio < min) {
        gagal.push(`${fg} di atas ${bg}: ${warnaFg} / ${warnaBg} = ${rasio.toFixed(2)}:1 (min ${min})`);
      }
    }
    assert.deepEqual(gagal, [], `mode ${nama} punya kontras gagal:\n  ${gagal.join('\n  ')}`);
  });
}
