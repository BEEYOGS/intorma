/**
 * Penjaga aksesibilitas tema & logo.
 *
 * Dua cacat NYATA yang ditemukan lewat pengukuran di browser, bukan dugaan:
 *
 *   1. `input:focus-visible { outline: none }` telanjang. Kontrol formulir yang
 *      tidak memakai kelas `.field` kehilangan SATU-SATUNYA indikator fokusnya.
 *      Terukur di /kalkulator dan /order: 4–5 tombol dropdown `<select>` tidak
 *      berubah sama sekali saat difokus (outline `none`, box-shadow `none`).
 *   2. `<BrandLogo>` tanpa `width`/`height` intrinsik. `w-auto` mengambil lebar
 *      intrinsik SVG (1134px). Terukur di viewport 534px: logo melar sampai
 *      1142px dan halaman jadi bisa digeser mendatar.
 *
 * Kedua tes membaca berkas sumber sebagai kebenaran, bukan menyalin nilai.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const akar = process.cwd();
const css = readFileSync(join(akar, 'src', 'index.css'), 'utf8');
const logo = readFileSync(join(akar, 'src', 'components', 'ui', 'BrandLogo.tsx'), 'utf8');

/** Ambil satu blok aturan CSS berdasarkan selektornya, toleran CRLF & spasi. */
function aturan(selektor: string): string | null {
  /* Selektor boleh berlanjut lintas baris (grup selektor), jadi newline ikut dicocokkan. */
  const pola = new RegExp(
    `${selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?\\{([^}]*)\\}`,
    'i',
  );
  const m = css.match(pola);
  return m ? m[0] : null;
}

test('kontrol formulir tidak boleh kehilangan indikator fokus', () => {
  /*
   * Blok yang mematikan outline WAJIB diikuti aturan yang memberi outline
   * pengganti untuk kontrol tanpa cincin `.field`. Kalau perbaikan dibatalkan,
   * blok pengganti hilang dan tes ini gagal.
   */
  const mematikan = aturan('input:focus-visible,');
  assert.ok(mematikan, 'blok input:focus-visible tidak ditemukan di index.css');
  assert.match(mematikan, /outline:\s*none/, 'blok ini seharusnya mematikan outline');

  const pengganti = css.match(
    /input:focus-visible:not\(\.field\)[\s\S]{0,600}?outline:\s*2px solid var\(--v2-border-focus\)/,
  );
  assert.ok(
    pengganti,
    'tidak ada outline pengganti untuk input/textarea/select yang BUKAN .field — ' +
      'kontrol itu kehilangan indikator fokus sepenuhnya',
  );

  /* `.field` sendiri harus punya cincin box-shadow, bukan sekadar outline: none. */
  const field = aturan('.field:focus,');
  assert.ok(field, '.field tidak punya aturan fokus');
  assert.match(field, /box-shadow:\s*0 0 0 3px var\(--accent-soft\)/, '.field kehilangan cincin');
  assert.match(field, /:focus-visible/, '.field hanya menangani :focus, bukan :focus-visible');
});

test('logo punya dimensi intrinsik agar tidak melar mengikuti lebar SVG', () => {
  assert.match(logo, /width=\{[A-Z_]+\}/, 'BrandLogo tidak memberi width intrinsik');
  assert.match(logo, /height=\{[A-Z_]+\}/, 'BrandLogo tidak memberi height intrinsik');

  /*
   * Rasio intrinsik harus sama dengan geometri berkas SVG asli. Kalau angkanya
   * salah ketik, logo akan gepeng walau tes sebelumnya lolos.
   *
   * `public/int.svg` memakai satuan inci ("11.811in" x "2.54488in"), bukan
   * piksel, jadi yang dibandingkan adalah `viewBox` — sumber kebenaran rasio.
   * Piksel intrinsik yang diukur browser (1134x244) adalah pembulatan dari
   * 11.811in * 96dpi = 1133.86 dan 2.54488in * 96dpi = 244.31, jadi tidak
   * boleh dibandingkan `persis` dengan representasi desimal di berkas SVG.
   */
  const svg = readFileSync(join(akar, 'public', 'int.svg'), 'utf8');
  const vb = svg.match(/viewBox="([\d.\s-]+)"/)?.[1];
  assert.ok(vb, 'public/int.svg tidak punya viewBox');
  const [, , vw, vh] = vb.trim().split(/\s+/).map(Number);
  assert.ok(vw > 0 && vh > 0, `viewBox tidak valid: ${vb}`);

  const ambil = (nama: string) => {
    const m = logo.match(new RegExp(`const ${nama} = (\\d+);`));
    assert.ok(m, `konstanta ${nama} tidak ada di BrandLogo`);
    return Number(m[1]);
  };
  const rSvg = vw / vh;
  const rKode = ambil('RASIO_LEBAR') / ambil('RASIO_TINGGI');
  assert.ok(
    Math.abs(rSvg - rKode) < 0.005,
    `rasio logo menyimpang: SVG ${rSvg.toFixed(4)} vs kode ${rKode.toFixed(4)} — logo akan gepeng`,
  );
});

/**
 * Aturan Web Interface Guidelines (vercel-labs/web-interface-guidelines):
 *
 *   "Never `outline-none` / `outline: none` without focus replacement."
 *
 * Ini BUKAN temuan teoretis. Diukur di tier produksi (`/admin/login`, mode
 * gelap): input sandi saat difokus punya `outline: rgb(254, 80, 13) none 2px`,
 * `border-color` tidak berubah, dan `box-shadow` tidak berubah — nol indikator.
 * Penyebabnya dua lapis: `Input.tsx` memakai cincin netral Tailwind
 * (`ring-neutral-900/10`, `dark:ring-white/10`) yang praktis tak terlihat, dan
 * pemanggil menimpanya dengan border netral.
 *
 * Tes ini menelusuri SEMUA berkas src dan menuntut, untuk setiap pemakaian
 * `outline-none`, ada pengganti eksplisit di baris yang sama.
 */
function berkasSumber(dir: string): string[] {
  const hasil: string[] = [];
  for (const entri of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entri.name);
    if (entri.isDirectory()) hasil.push(...berkasSumber(p));
    else if (entri.name.endsWith('.tsx')) hasil.push(p);
  }
  return hasil;
}

test('setiap outline-none punya pengganti fokus eksplisit', () => {
  /*
   * Kontainer non-fokus dikecualikan dengan alasan tertulis, bukan dibiarkan
   * lolos diam-diam: dialog & popover memasang fokus ke kontrol di dalamnya,
   * dan `<section tabIndex={-1}>` adalah sasaran lompat ("skip link") yang
   * sudah punya `focus-visible:ring-*` sendiri.
   */
  const dikecualikan = ['src/components/ui/shadcn/dialog.tsx', 'src/components/ui/shadcn/popover.tsx'];
  const pelanggaran: string[] = [];

  for (const berkas of berkasSumber(join(akar, 'src'))) {
    const relatif = relative(akar, berkas).split(sep).join('/');
    if (dikecualikan.includes(relatif)) continue;
    const baris = readFileSync(berkas, 'utf8').split(/\r?\n/);
    baris.forEach((isi, i) => {
      if (!/outline-none/.test(isi)) return;
      const adaPengganti =
        /focus-visible:outline/.test(isi) ||
        /focus-visible:ring/.test(isi) ||
        /focus:outline-2/.test(isi);
      if (!adaPengganti) pelanggaran.push(`${relatif}:${i + 1}`);
    });
  }

  assert.deepEqual(
    pelanggaran,
    [],
    `outline-none tanpa pengganti fokus: ${pelanggaran.join(', ')} — ` +
      'pengguna keyboard tidak akan tahu kontrol mana yang aktif',
  );
});

test('komponen Input memberi indikator fokus tanpa bergantung pada aturan global', () => {
  /*
   * `ring-neutral-900/10` di atas latar #09090b adalah kontras ~1.02:1 —
   * secara praktis tidak ada. Nilai netral Tailwind tidak boleh menjadi
   * indikator fokus.
   *
   * KEJUJURAN PENGUJIAN. Percobaan mutasi memberi dua pelajaran:
   *
   *   M61 — menghapus `focus-visible:outline-[var(--accent)]` dari
   *         `baseInputCls` TIDAK menggigit, karena aturan global di
   *         `index.css` (`input:focus-visible:not(.field) { outline: … }`)
   *         tetap memberi outline. Tes lama mencari string di berkas, bukan
   *         perilaku.
   *   M63 — menghapus aturan global itu MENGGIGIT, membuktikan jaring
   *         pengamannya nyata dan teruji.
   *
   * Jadi yang dikunci di sini bukan "Input membawa outline sendiri" (ia TIDAK,
   * dan itu wajar karena ada jaring pengaman), tetapi "Input tidak memakai
   * cincin netral tak terlihat" dan "jaring pengaman itu masih ada". Klaim
   * yang lebih kuat akan jadi kebohongan.
   */
  const input = readFileSync(join(akar, 'src', 'components', 'ui', 'Input.tsx'), 'utf8');
  assert.doesNotMatch(input, /ring-neutral-\d+\/\d+/, 'Input memakai cincin netral Tailwind');
  assert.doesNotMatch(input, /dark:focus:ring-white\/\d+/, 'Input memakai cincin putih transparan');

  assert.match(
    css,
    /*
     * Jarak selektor → deklarasi terukur 226 karakter (grup empat selektor
     * dengan indentasi CRLF), jadi batasnya 400. Jangan diperketat tanpa
     * mengukur ulang: batas 120 sempat membuat tes gagal padahal aturannya ada.
     */
    /input:focus-visible:not\(\.field\)[\s\S]{0,400}?outline:\s*2px solid var\(--v2-border-focus\)/,
    'jaring pengaman outline global hilang — seluruh input kehilangan indikator fokus',
  );
});
