/**
 * Penjaga sistem desain Obsidian Geist Nyx v2 (OpenCode Console Dark).
 *
 * Tujuan: memastikan migrasi dari v1 (jingga + radius asimetris + tema ganda)
 * ke v2 (obsidian berlapis, hairline 0.5px, radius 2/4/6/8, Royal Blue hanya
 * untuk fokus/seleksi/kartu aksi, dark-only) tidak diam-diam mundur.
 *
 * Semua pengecualian di bawah adalah berkas karya/cetak/pratinjau yang memang
 * menyimpan warna sampel atau bayangan kertas, bukan chrome UI.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const rel = (p: string) => relative(ROOT, p).split('\\').join('/');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (['node_modules', '.next'].includes(entry.name)) continue;
    const next = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(next, out);
    else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(next);
  }
  return out;
}

const SUMBER = [...walk('src'), ...walk('app')];
const TSX = SUMBER.filter((f) => /\.tsx?$/.test(f));

/** Ambil blok CSS yang dimulai pada indeks kurung kurawal pembuka. */
function blokKurung(css: string, openIndex: number, label: string): string {
  let depth = 0;
  for (let i = openIndex; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(openIndex, i + 1);
    }
  }
  throw new Error(`blok ${label} tidak tertutup`);
}

function blokSelektor(css: string, selektor: string): string {
  const m = new RegExp(`^${selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`, 'm').exec(css);
  assert.ok(m, `blok ${selektor} tidak ditemukan`);
  return blokKurung(css, m.index + m[0].length - 1, selektor);
}

const CSS_SPA = read('src/index.css');
const CSS_NEXT = read('app/globals.css');
const VARIAN_CSS: ReadonlyArray<readonly [string, string]> = [
  ['SPA', CSS_SPA],
  ['Next', CSS_NEXT],
];

/** Token kanonik v2 (skill obsidian-geist-nyx v2). */
const TOKEN_V2: Record<string, string> = {
  '--v2-bg-deep': '#080808',
  '--v2-bg-base': '#111111',
  '--v2-bg-layer-01': '#1a1a1a',
  '--v2-bg-layer-02': '#232323',
  '--v2-bg-layer-03': '#2f2f2f',
  '--v2-bg-button-neutral': 'rgba(255, 255, 255, 0.055)',
  '--v2-bg-button-neutral-hover': 'rgba(255, 255, 255, 0.095)',
  '--v2-bg-button-contrast': '#dbdbdb',
  '--v2-bg-button-contrast-hover': '#eeeeee',
  '--v2-bg-accent': '#3b5cf6',
  '--v2-bg-accent-hover': '#2c47c8',
  '--v2-sidebar-hover': 'rgba(255, 255, 255, 0.085)',
  '--v2-row-hover': 'rgba(255, 255, 255, 0.035)',
  '--v2-border-muted': 'rgba(255, 255, 255, 0.065)',
  '--v2-border-base': 'rgba(255, 255, 255, 0.095)',
  '--v2-border-strong': 'rgba(255, 255, 255, 0.16)',
  '--v2-border-focus': '#a2bcff',
  '--v2-text-base': '#fafafa',
  '--v2-text-muted': '#aeaeae',
  '--v2-text-faint': '#8e8e8e',
  '--v2-text-inverse': '#161616',
  '--v2-text-accent': '#a2bcff',
  '--v2-success-bg': '#14361d',
  '--v2-success-fg': '#6bd586',
  '--v2-success-border': '#1d783c',
  '--v2-warning-bg': '#4b4025',
  '--v2-warning-fg': '#f2cf76',
  '--v2-warning-border': '#ac8833',
  '--v2-danger-bg': '#461516',
  '--v2-danger-fg': '#f17471',
  '--v2-danger-border': '#97252b',
  '--v2-info-bg': '#021945',
  '--v2-info-fg': '#7698fd',
  '--v2-info-border': '#2c47c8',
  '--radius-xs': '2px',
  '--radius-sm': '4px',
  '--radius-md': '6px',
  '--radius-lg': '8px',
  '--ease-out-console': 'cubic-bezier(0.23, 1, 0.32, 1)',
  '--ease-drawer': 'cubic-bezier(0.32, 0.72, 0, 1)',
  '--v2-elevation-raised':
    '0px -0.5px 0px 0px rgba(255, 255, 255, 0.06), 0px 0px 0px 0.5px rgba(255, 255, 255, 0.16), 0px 1px 2px 0px rgba(0, 0, 0, 0.3), 0px 2px 4px 0px rgba(0, 0, 0, 0.3)',
  '--v2-elevation-floating':
    '0px -0.5px 0px 0px rgba(255, 255, 255, 0.08), 0px 0px 0px 0.5px rgba(255, 255, 255, 0.16), 0px 8px 24px -4px rgba(0, 0, 0, 0.45), 0px 24px 48px -12px rgba(0, 0, 0, 0.5)',
  '--v2-elevation-button-neutral':
    '0px -0.5px 0px 0px rgba(255, 255, 255, 0.1), 0px 0px 0px 0.5px rgba(255, 255, 255, 0.2), 0px 1px 2px 0px rgba(0, 0, 0, 0.4)',
  '--v2-elevation-button-contrast':
    '0px -0.5px 0px 0px rgba(255, 255, 255, 0.3), 0px 0px 0px 0.5px rgba(255, 255, 255, 0.4), 0px 1px 2px 0px rgba(0, 0, 0, 0.45)',
  '--v2-elevation-input':
    '0px -0.5px 0px 0px rgba(255, 255, 255, 0.06), 0px 0px 0px 0.5px rgba(255, 255, 255, 0.16), 0px 1px 2px 0px transparent',
};

function luminance(hex: string): number {
  const bersih = hex.replace('#', '');
  const penuh = bersih.length === 3 ? bersih.split('').map((c) => c + c).join('') : bersih.slice(0, 6);
  const lin = (i: number) => {
    const c = parseInt(penuh.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
}

function kontras(a: string, b: string): number {
  const [terang, gelap] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (terang + 0.05) / (gelap + 0.05);
}

for (const [nama, css] of VARIAN_CSS) {
  test(`${nama}: token v2 kanonik ada di :root dan html.dark (dark-only)`, () => {
    for (const selektor of [':root', 'html.dark']) {
      const isi = norm(blokSelektor(css, selektor));
      assert.ok(isi.includes('color-scheme: dark;'), `${selektor} harus color-scheme: dark`);
      for (const [token, nilai] of Object.entries(TOKEN_V2)) {
        assert.ok(
          isi.includes(`${token}: ${norm(nilai)};`),
          `${nama} ${selektor}: ${token} harus bernilai ${nilai}`,
        );
      }
      assert.ok(isi.includes('--accent: #dbdbdb;'), `${selektor}: --accent harus netral #dbdbdb`);
      assert.ok(isi.includes('--on-accent: #161616;'), `${selektor}: --on-accent harus #161616`);
      assert.match(isi, /--font-sans:\s*"Inter",\s*"Geist/, `${selektor}: --font-sans harus Inter/Geist`);
      assert.match(
        isi,
        /--font-mono:\s*"JetBrains Mono",\s*ui-monospace/,
        `${selektor}: --font-mono harus JetBrains Mono`,
      );
    }
  });

  test(`${nama}: aturan wajib selection, fokus, scrollbar, reduced-motion, dan @layer components`, () => {
    const rata = norm(css);
    const selection = /(?:^|[}\s])::selection\s*\{([^}]*)\}/.exec(rata);
    assert.ok(selection, 'blok ::selection v2 wajib ada');
    assert.equal(
      norm(selection[1]),
      'background-color: var(--v2-bg-accent); color: #ffffff;',
      'aturan ::selection v2 persis wajib ada',
    );
    const fokus = /(?:^|[}\s]):focus-visible\s*\{([^}]*)\}/.exec(rata);
    assert.ok(fokus, 'blok :focus-visible v2 wajib ada');
    assert.equal(
      norm(fokus[1]),
      'outline: 2px solid var(--v2-border-focus); outline-offset: 2px; border-radius: 4px;',
      'aturan :focus-visible v2 persis wajib ada',
    );
    assert.match(
      rata,
      /\* \{ scrollbar-width: none; -ms-overflow-style: none; \}/,
      'scrollbar-width: none wajib untuk semua elemen',
    );
    assert.match(
      rata,
      /\*::-webkit-scrollbar \{ display: none; width: 0; height: 0; \}/,
      '::-webkit-scrollbar wajib disembunyikan',
    );
    assert.match(rata, /@media \(prefers-reduced-motion: reduce\)/, 'prefers-reduced-motion wajib ada');

    const m = /@layer components\s*\{/.exec(css);
    assert.ok(m, `${nama}: @layer components tidak ditemukan`);
    const komponen = norm(blokKurung(css, m.index + m[0].length - 1, '@layer components'));
    for (const kelas of [
      '.oc-card {',
      '.oc-input {',
      '.oc-btn {',
      '.oc-btn-primary {',
      '.oc-btn-neutral {',
      '.oc-btn-ghost {',
      '.oc-tag {',
      '.oc-switch {',
      '.oc-switch-track {',
      '.oc-switch-thumb {',
    ]) {
      assert.ok(komponen.includes(kelas), `${nama}: ${kelas} harus berada di dalam @layer components`);
    }
    assert.match(
      komponen,
      /\.oc-btn-primary \{[^}]*background-color: var\(--v2-bg-button-contrast\);[^}]*color: var\(--v2-text-inverse\);/,
      'tombol primer v2 harus kontras netral #dbdbdb dengan tinta #161616',
    );
    const ocBtn = /\.oc-btn \{[^}]*\}/.exec(komponen);
    assert.ok(ocBtn, 'blok .oc-btn wajib ada');
    assert.match(
      ocBtn[0],
      /transition: background-color 150ms var\(--ease-out-console\), border-color 150ms var\(--ease-out-console\), color 150ms var\(--ease-out-console\), transform 150ms var\(--ease-out-console\);/,
      'motion .oc-btn wajib 150ms ease-out-console (tidak boleh melambat)',
    );
    assert.match(rata, /font-size: 0\.8125rem;/, 'body/UI 13px wajib ada');
  });

  test(`${nama}: token semantik lolos kontras WCAG AA`, () => {
    const isi = blokSelektor(css, ':root');
    const ambil = (token: string) => {
      const m = new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6});`).exec(isi);
      assert.ok(m, `${token} tidak ditemukan`);
      return m[1];
    };
    for (const status of ['success', 'warning', 'danger', 'info']) {
      const rasio = kontras(ambil(`--v2-${status}-fg`), ambil(`--v2-${status}-bg`));
      assert.ok(rasio >= 4.5, `${status} fg/bg hanya ${rasio.toFixed(2)}:1 (< 4.5 AA)`);
    }
    assert.ok(
      kontras(ambil('--v2-bg-button-contrast'), ambil('--v2-text-inverse')) >= 4.5,
      'tombol primer #dbdbdb/#161616 harus lolos AA',
    );
  });
}

/* ------------------------------------------------------------------ */
/* Pindai sumber untuk pantangan v1                                    */
/* ------------------------------------------------------------------ */

/** Berkas karya/cetak/pratinjau: warna sampel & bayangan kertas diizinkan. */
const BERKAS_KARYA = new Set([
  'src/components/admin/BrandAppIcon.tsx',
  'src/components/admin/MockupProdukComposer.tsx',
  'src/components/admin/QuickCanvasComposer.tsx',
  'src/components/ui/BcaBankCard.tsx',
  'src/components/ui/PrintMockup.tsx',
  'src/pages/customer/HomeVariants.tsx',
  'src/pages/customer/NotaPage.tsx',
  'app/admin/desain/page.tsx',
  'app/admin/imposisi/page.tsx',
  'src/lib/designer-engine.ts',
  'src/lib/intorma-core-engine.ts',
]);

const POLA_JINGGA =
  /#(?:fe500d|f97316|ea580c|c2410c|ff4a35)\b|rgba?\(\s*249\s*,\s*115\s*,\s*22\b|rgba?\(\s*254\s*,\s*80\s*,\s*13\b/gi;

test('tidak ada jingga v1 di UI (hex/rgba) di luar berkas karya & sampel gamut', () => {
  const pelanggaran: string[] = [];
  for (const berkas of SUMBER) {
    if (BERKAS_KARYA.has(berkas)) continue;
    const baris = read(berkas).split('\n');
    for (const [i, isi] of baris.entries()) {
      POLA_JINGGA.lastIndex = 0;
      if (!POLA_JINGGA.test(isi)) continue;
      if (
        berkas === 'src/pages/admin/AdminCoreEnginePage.tsx' &&
        /useState\('#f97316'\)|placeholder="#f97316"|\['#f97316'/.test(isi)
      ) {
        continue;
      }
      pelanggaran.push(`${berkas}:${i + 1}: ${isi.trim().slice(0, 120)}`);
    }
  }
  assert.deepEqual(pelanggaran, [], `jingga v1 ditemukan:\n${pelanggaran.join('\n')}`);
});

test('tidak ada kelas dark:, radius asimetris/besar, atau bayangan berat di UI', () => {
  const pelanggaran: string[] = [];
  for (const berkas of TSX) {
    const isi = read(berkas);
    const baris = isi.split('\n');
    for (const [i, l] of baris.entries()) {
      const lokasi = `${berkas}:${i + 1}`;
      if (/\bdark:[a-z[]/.test(l) && !BERKAS_KARYA.has(berkas)) {
        pelanggaran.push(`dark: ${lokasi}`);
      }
      if (/\brounded-(?:bl|br|tl|tr)-(?:none|sm|md|lg|xl|2xl|3xl)\b|\brounded-bl-none\b/.test(l)) {
        pelanggaran.push(`radius-asimetris: ${lokasi}`);
      }
      if (
        /\brounded-(?:xl|2xl|3xl)\b/.test(l) &&
        ![
          'src/components/admin/BrandAppIcon.tsx',
          'src/components/admin/MockupProdukComposer.tsx',
          'src/components/admin/QuickCanvasComposer.tsx',
          'src/components/ui/PrintMockup.tsx',
          'src/pages/customer/HomeVariants.tsx',
        ].includes(berkas)
      ) {
        pelanggaran.push(`radius-besar: ${lokasi}`);
      }
      if (
        /\bshadow-(?:sm|md|lg|xl|2xl)\b/.test(l) &&
        ![
          'src/components/admin/BrandAppIcon.tsx',
          'src/components/admin/MockupProdukComposer.tsx',
          'src/components/admin/QuickCanvasComposer.tsx',
          'src/components/ui/PrintMockup.tsx',
          'src/pages/customer/NotaPage.tsx',
        ].includes(berkas)
      ) {
        pelanggaran.push(`bayangan-kelas: ${lokasi}`);
      }
      if (
        /\bshadow-\[0_/.test(l) &&
        berkas !== 'src/components/ui/StackedActionCard.tsx' &&
        ![
          'src/components/ui/BcaBankCard.tsx',
          'src/components/ui/PrintMockup.tsx',
          'src/pages/customer/NotaPage.tsx',
        ].includes(berkas)
      ) {
        pelanggaran.push(`bayangan-arbitrer: ${lokasi}`);
      }
    }
  }
  assert.deepEqual(pelanggaran, [], `pelanggaran kelas v2:\n${pelanggaran.join('\n')}`);
});

test('tidak ada CSS variable tak terdefinisi (--brand, --text, dll.) di sumber', () => {
  const pelanggaran: string[] = [];
  const pola = /var\(--(?:brand|text|radius|surface-2|destructive|accent-contrast)\)/;
  for (const berkas of SUMBER) {
    const baris = read(berkas).split('\n');
    for (const [i, l] of baris.entries()) {
      if (pola.test(l)) pelanggaran.push(`${berkas}:${i + 1}: ${l.trim().slice(0, 120)}`);
    }
  }
  assert.deepEqual(pelanggaran, [], `variabel tak terdefinisi:\n${pelanggaran.join('\n')}`);
});

test('latar putih hanya di QR, logo bank, pratinjau unggahan, atau berkas karya/cetak', () => {
  const BOLEH_PUTIH = new Set([
    'src/components/payment/MidtransCheckoutPanel.tsx',
    'src/components/ui/BcaBankCard.tsx',
    'src/components/ui/FileUploadZone.tsx',
    'src/components/ui/PrintMockup.tsx',
    'src/components/ui/StackedActionCard.tsx',
    'src/pages/admin/AdminPaymentsPage.tsx',
    'src/pages/customer/DownloadPage.tsx',
    'src/pages/customer/HomeVariants.tsx',
    'src/pages/customer/NotaPage.tsx',
    'src/pages/customer/PenawaranPage.tsx',
    'src/pages/customer/TrackPage.tsx',
    'app/admin/qr/page.tsx',
    'app/admin/sistem/page.tsx',
    'app/nota/[kode]/page.tsx',
    'app/penawaran/page.tsx',
  ]);
  const pelanggaran: string[] = [];
  for (const berkas of SUMBER) {
    const isi = read(berkas);
    if (/\bbg-white\b/.test(isi) && !BOLEH_PUTIH.has(berkas)) pelanggaran.push(berkas);
  }
  assert.deepEqual(pelanggaran, [], `bg-white di luar allowlist:\n${pelanggaran.join('\n')}`);
});

/* ------------------------------------------------------------------ */
/* Logo resmi, komponen tanda tangan, dan shell v2                     */
/* ------------------------------------------------------------------ */

test('logo resmi dipertahankan dengan dimensi intrinsik dan tanpa placeholder teks', () => {
  for (const aset of ['public/int.svg', 'public/int-dark.svg', 'public/icon.svg', 'public/apple-touch-icon.png']) {
    assert.ok(existsSync(join(ROOT, aset)), `${aset} harus ada`);
    assert.ok(statSync(join(ROOT, aset)).size > 100, `${aset} tidak boleh kosong`);
  }
  const svg = read('public/int.svg');
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  assert.ok(vb, 'viewBox int.svg tidak terbaca');
  const rasioSvg = Number(vb[1]) / Number(vb[2]);

  const brand = read('src/components/ui/BrandLogo.tsx');
  assert.match(brand, /\/int\.svg/, 'BrandLogo harus memakai /int.svg');
  assert.match(brand, /\/int-dark\.svg/, 'BrandLogo harus memakai /int-dark.svg');
  const lw = /RASIO_LEBAR\s*=\s*(\d+)/.exec(brand);
  const lh = /RASIO_TINGGI\s*=\s*(\d+)/.exec(brand);
  assert.ok(lw && lh, 'BrandLogo harus punya konstanta rasio intrinsik');
  assert.ok(
    Math.abs(Number(lw[1]) / Number(lh[1]) - rasioSvg) < 0.01,
    'rasio BrandLogo harus sama dengan viewBox int.svg',
  );
  assert.match(brand, /width=\{RASIO_LEBAR\}/);
  assert.match(brand, /height=\{RASIO_TINGGI\}/);
  assert.match(brand, /alt="in\.torma"/);

  const nextShell = read('app/_components/NextShell.tsx');
  const nextAdmin = read('app/_components/NextAdminShell.tsx');
  for (const [nama, isi] of [
    ['NextShell', nextShell],
    ['NextAdminShell', nextAdmin],
  ] as const) {
    assert.match(isi, /<img[^>]*src="\/int\.svg"/, `${nama} harus memakai wordmark resmi /int.svg`);
    const img = /<img\s+src="\/int\.svg"[\s\S]{0,260}?width=\{(\d+)\}[\s\S]{0,160}?height=\{(\d+)\}/.exec(isi);
    assert.ok(img, `${nama}: img /int.svg harus punya width/height eksplisit`);
    assert.ok(
      Math.abs(Number(img[1]) / Number(img[2]) - rasioSvg) < 0.01,
      `${nama}: dimensi wordmark harus mengikuti rasio viewBox`,
    );
    assert.doesNotMatch(isi, />\s*in\s*<\/(?:span|div)>/, `${nama}: placeholder teks "in" dilarang`);
  }
  assert.match(nextAdmin, /src="\/icon\.svg"/, 'NextAdminShell harus memakai monogram /icon.svg di layar sempit');
  assert.match(nextAdmin, /src="\/icon\.svg"[\s\S]{0,160}?width=\{300\}[\s\S]{0,120}?height=\{300\}/);

  const layout = read('app/layout.tsx');
  assert.match(layout, /icons:\s*\{[\s\S]*?icon:\s*'\/icon\.svg'[\s\S]*?apple:\s*'\/apple-touch-icon\.png'/);
  const html = read('index.html');
  assert.match(html, /rel="icon"[^>]*href="\/icon\.svg"/);
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
  assert.match(read('src/components/layout/AdminShell.tsx'), /<BrandLogo/, 'sidebar admin harus memakai wordmark resmi');
});

test('StackedActionCard Royal Blue sesuai spesifikasi dan maksimal satu per halaman', () => {
  const kartu = read('src/components/ui/StackedActionCard.tsx');
  for (const wajib of [
    'bg-[#283c82]/90',
    'bg-[#3b5cf6]',
    'rounded-[8px]',
    'p-5',
    'shadow-[0_12px_32px_-10px_rgba(59,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]',
    'ChevronRight',
    'AppLink',
  ]) {
    assert.ok(kartu.includes(wajib), `StackedActionCard kehilangan ${wajib}`);
  }
  assert.match(
    kartu,
    /<AppLink[\s\S]*?\bmin-h-11\b[\s\S]*?rounded-\[6px\]/,
    'tautan aksi StackedActionCard harus punya target sentuh minimal 44px (min-h-11)',
  );

  const pemakaian: Record<string, number> = {};
  for (const berkas of TSX) {
    if (berkas === 'src/components/ui/StackedActionCard.tsx') continue;
    const jumlah = (read(berkas).match(/<StackedActionCard\b/g) ?? []).length;
    if (jumlah > 0) pemakaian[berkas] = jumlah;
  }
  for (const [berkas, jumlah] of Object.entries(pemakaian)) {
    assert.ok(jumlah <= 1, `${berkas} memakai ${jumlah} StackedActionCard (maksimal 1 per halaman)`);
  }
  assert.equal(pemakaian['src/pages/customer/HomePage.tsx'], 1, 'HomePage harus memakai satu StackedActionCard');
});

test('form pencarian Next home tidak meluber di viewport 320px', () => {
  const page = read('app/page.tsx');
  assert.match(
    page,
    /<input[^>]*className="[^"]*\bmin-w-0\b[^"]*"/,
    'input pencarian Next home butuh min-w-0 agar flex tidak memaksa overflow horizontal',
  );
  assert.match(
    page,
    /<button[^>]*type="submit"[^>]*className="[^"]*\bshrink-0\b[^"]*"[^>]*>[\s\S]*?Cari/,
    'tombol Cari Next home butuh shrink-0 agar tidak terdorong keluar viewport',
  );
});

test('CrownRosette 10 kelopak emas terpasang di avatar konsol admin', () => {
  const rosette = read('src/components/ui/CrownRosette.tsx');
  for (const wajib of [
    'viewBox="0 0 24 24"',
    'M12 1.2c1.2 0 2.1.85 2.75 1.8',
    'M7.6 14.3L6.9 9.5l3 2.1L12 8.2l2.1 3.4 3-2.1-.7 4.8H7.6Zm0 1.2h8.8v1.1H7.6v-1.1Z',
    'fill="#d9b44a"',
    'fill="#6e5718"',
    'aria-hidden="true"',
  ]) {
    assert.ok(rosette.includes(wajib), `CrownRosette kehilangan ${wajib}`);
  }
  const adminShell = read('src/components/layout/AdminShell.tsx');
  assert.match(adminShell, /import \{ CrownRosette \}/);
  assert.match(
    adminShell,
    /<CrownRosette[^>]*className="[^"]*-left-1\.5[^"]*-top-1\.5[^"]*size-\[18px\][^"]*"/,
    'rosette harus menimpa sudut kiri-atas avatar bulat (-left-1.5 -top-1.5)',
  );
});

test('shell v2: outer #080808, sidebar datar 208px, panel utama #111111 berbingkai 6px, header 48px', () => {
  const admin = read('src/components/layout/AdminShell.tsx');
  const outer = /<div className="([^"]*min-h-dvh[^"]*)"/.exec(admin)?.[1] ?? '';
  for (const kelas of ['flex', 'min-h-dvh', 'bg-[#080808]', 'md:gap-2', 'md:p-2']) {
    assert.ok(outer.split(' ').includes(kelas), `outer AdminShell kehilangan ${kelas}`);
  }
  const aside = /<aside className="([^"]*w-\[208px\][^"]*)"/.exec(admin)?.[1] ?? '';
  assert.ok(aside.includes('bg-[#080808]'), 'sidebar desktop harus datar #080808');
  const panel = /<div className="([^"]*bg-\[#111111\][^"]*)"/.exec(admin)?.[1] ?? '';
  for (const kelas of [
    'bg-[#111111]',
    'md:rounded-[6px]',
    'md:border-[0.5px]',
    'md:border-[var(--v2-border-muted)]',
  ]) {
    assert.ok(panel.split(' ').includes(kelas), `panel utama AdminShell kehilangan ${kelas}`);
  }
  const headerAdmin = /<header className="([^"]*flex min-h-14 flex-wrap[^"]*)"/.exec(admin)?.[1] ?? '';
  assert.ok(headerAdmin.includes('bg-[#111111]/85'), 'header admin harus #111111/85');
  assert.ok(headerAdmin.includes('sm:h-12'), 'header admin desktop harus 48px (h-12)');

  const header = read('src/components/layout/Header.tsx');
  assert.match(header, /<header[\s\S]{0,240}className=\{cx\([\s\S]{0,220}sticky top-0/);
  assert.ok(header.includes('shell flex h-12 items-center'), 'header publik harus 48px');
  assert.ok(!/\bh-16\b/.test(header), 'header publik tidak boleh kembali 64px (h-16)');
  const footer = read('src/components/layout/Footer.tsx');
  assert.match(footer, /<footer className="[^"]*bg-\[#080808\][^"]*"/);
});

test('dark-only: tema terang dan toggle tema sudah dihapus', () => {
  const init = read('public/theme-init.js');
  assert.ok(init.includes("classList.add('dark')"), 'theme-init harus selalu memasang kelas dark');
  assert.ok(!init.includes("classList.remove('dark')"), 'theme-init tidak boleh melepas kelas dark');
  assert.ok(!init.includes("getItem('intorma-theme')"), 'theme-init tidak boleh membaca preferensi tema');
  assert.ok(init.includes("'#080808'"), 'theme-init harus memaksa theme-color #080808');

  const html = read('index.html');
  assert.match(html, /<meta name="theme-color" content="#080808" \/>/);
  const layout = read('app/layout.tsx');
  assert.match(layout, /themeColor:\s*'#080808'/);
  assert.match(layout, /colorScheme:\s*'dark'/);
  assert.match(layout, /<html lang="id" className="dark">/);
  assert.match(read('vite.config.ts'), /theme_color:\s*'#080808'/);

  const toggle = SUMBER.filter((f) => read(f).includes('toggleTheme'));
  assert.deepEqual(toggle, [], 'toggle tema tidak boleh tersisa');
});
