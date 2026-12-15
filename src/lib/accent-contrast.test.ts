/**
 * Penjaga palet aksen.
 *
 * Pemilik produk: "logika monokrome nya itu semuanya gak harus monochrome,
 * harus ada aksen warna juga, jangan hitam putih."
 *
 * Sebelum ini `--accent` adalah `#fafafa` (mode gelap) dan `#09090b` (mode
 * terang) — aksen yang secara harfiah hitam/putih, sehingga tidak ada satu pun
 * warna hangat di seluruh antarmuka. Tes ini mengunci dua hal:
 *
 *   1. Aksen benar-benar BERWARNA (chroma nyata), bukan netral.
 *   2. Teks di atas aksen tetap lolos WCAG AA 4.5:1.
 *
 * Nomor 2 bukan formalitas: aksen NyX UI (#fe500d) hanya 3.16:1 terhadap teks
 * PUTIH, tetapi 6.00:1 terhadap teks HITAM. Mengubah `--on-accent` menjadi putih
 * akan merusak keterbacaan semua tombol utama tanpa menghilangkan warna apa pun,
 * dan tanpa tes ini hal itu tidak akan tertangkap.
 *
 * Tes ini membaca `src/index.css` sebagai sumber kebenaran, bukan menyalin nilai
 * token — menyalin nilai akan membuat tes lulus walau CSS-nya berubah.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8');

/**
 * Ambil blok `:root { ... }` atau `html.dark { ... }` beserta token di dalamnya.
 * Dicari per-blok karena `--accent` muncul dua kali dengan nilai berbeda.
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

const terang = blok(':root');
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
  ['mode terang', terang],
] as const) {
  test(`${nama}: aksen BERWARNA, bukan hitam/putih`, () => {
    /*
     * Ambang 40 dari 255 cukup untuk menolak semua netral (chroma 0) dan
     * tetap menerima jingga apa pun yang benar-benar terlihat.
     */
    const c = chroma(token['--accent']);
    assert.ok(
      c >= 40,
      `--accent ${token['--accent']} chroma hanya ${c}; sistem kembali monokrom`,
    );
    const netralTerlarang = ['#fafafa', '#09090b', '#ffffff', '#000000'];
    assert.ok(
      !netralTerlarang.includes(token['--accent'].toLowerCase()),
      `--accent ${token['--accent']} adalah netral — persis yang diminta dihapus`,
    );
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

test('kedua mode memakai keluarga hue yang sama (bukan dua merek berbeda)', () => {
  /*
   * Jingga terang dan jingga pekat harus tetap satu keluarga: kanal R dominan.
   * Bila suatu saat mode terang jadi biru, tes ini menangkapnya.
   */
  for (const [nama, token] of [
    ['gelap', gelap],
    ['terang', terang],
  ] as const) {
    const [r, g, b] = hexKeRgb(token['--accent']);
    assert.ok(r > g && g > b, `${nama}: ${token['--accent']} bukan jingga (R>G>B)`);
  }
});

test('latar gelap tetap gelap — hitam tetap dasar', () => {
  const [r, g, b] = hexKeRgb(gelap['--bg']);
  assert.ok(r < 30 && g < 30 && b < 30, `--bg ${gelap['--bg']} bukan latar gelap`);
});

test('kontras teks utama dipertahankan', () => {
  for (const [nama, token] of [
    ['gelap', gelap],
    ['terang', terang],
  ] as const) {
    const rasio = kontras(token['--text-primary'], token['--bg']);
    assert.ok(rasio >= 7, `${nama}: teks utama hanya ${rasio.toFixed(2)}:1`);
  }
});

/**
 * Tabel kontras SELURUH pasangan token, bukan hanya aksen.
 *
 * Ditemukan lewat pengukuran: pada mode TERANG, `--success` `#059669` hanya
 * 3.77:1 dan `--warning` `#d97706` hanya 3.19:1 terhadap `--on-status` —
 * keduanya GAGAL WCAG AA. Yang pertama merusak tulisan di kepala tangga status
 * pesanan (`OrderStatusTree.tsx:29`) dan penanda langkah yang sudah selesai
 * (`ProductionChecklist.tsx:199`, `ProductionProgressCard.tsx:79`); yang kedua
 * merusak penanda status siap (`ServiceCombobox.tsx:34`).
 *
 * Mode gelap lolos semua (10.24:1 dan 11.79:1) — cacatnya khas mode terang,
 * jadi menguji satu mode saja tidak cukup.
 */
const PASANGAN_WAJIB: ReadonlyArray<[fgbg: string, fg: string, bg: string, min: number]> = [
  ['teks utama', '--text-primary', '--bg', 7],
  ['teks sekunder', '--text-secondary', '--bg', 4.5],
  ['teks redup', '--text-muted', '--bg', 4.5],
  ['teks di atas aksen', '--on-accent', '--accent', 4.5],
  ['teks di atas status sukses', '--on-status', '--success', 4.5],
  ['teks di atas status bahaya', '--on-status', '--danger', 4.5],
  ['teks di atas status siap', '--on-status', '--warning', 4.5],
  ['teks di atas status info', '--on-status', '--info', 4.5],
  ['label sukses di atas latar', '--success-fg', '--bg', 4.5],
  ['label bahaya di atas latar', '--danger-fg', '--bg', 4.5],
  ['label siap di atas latar', '--warning-fg', '--bg', 4.5],
  ['label info di atas latar', '--info-fg', '--bg', 4.5],
];

for (const [nama, token] of [
  ['gelap', gelap],
  ['terang', terang],
] as const) {
  test(`mode ${nama}: setiap pasangan token teks/latar lolos WCAG AA`, () => {
    const gagal: string[] = [];
    for (const [label, fg, bg, min] of PASANGAN_WAJIB) {
      const warnaFg = token[fg];
      const warnaBg = token[bg];
      assert.ok(warnaFg, `${nama}: token ${fg} tidak ada`);
      assert.ok(warnaBg, `${nama}: token ${bg} tidak ada`);
      const rasio = kontras(warnaFg, warnaBg);
      if (rasio < min) {
        gagal.push(`${label}: ${warnaFg} di atas ${warnaBg} = ${rasio.toFixed(2)}:1 (min ${min})`);
      }
    }
    assert.deepEqual(gagal, [], `mode ${nama} punya kontras gagal:\n  ${gagal.join('\n  ')}`);
  });
}
