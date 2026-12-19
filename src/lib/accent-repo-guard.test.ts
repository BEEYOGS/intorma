/**
 * Penjaga: jangan pernah menaruh teks putih di atas latar terang milik tema.
 *
 * CACAT NYATA YANG SUDAH TERJADI (2026-12-15). Saat aksen monokrom diganti jingga:
 *
 *   `--gradient-brand` berubah dari putih→abu menjadi jingga terang, dan
 *   `--accent` menjadi #fe500d. Tetapi tujuh tempat masih menulis `text-white`.
 *
 * Akibatnya, diukur langsung di browser pada /admin/pesan: item menu aktif
 * "Pesan pelanggan" berlatar putih dengan teks `rgb(255,255,255)` — teks putih di
 * atas putih, praktis tidak terbaca. Itu bukan selera, itu kegagalan aksesibilitas.
 *
 * Tes ini menjaga dua hal:
 *   1. Tidak ada kombinasi kelas `gradient-*` + `text-white`/`bg-white`.
 *   2. Pemakaian `--accent`/`--on-accent` di CSS tetap ada (tema tidak diam-diam
 *      kembali ke hitam-putih).
 *
 * Repo-guard, bukan tes perilaku: rambatannya terlalu luas untuk dirender semua.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const AKAR = join(process.cwd(), 'src');

function berkasSumber(dir: string, hasil: string[] = []): string[] {
  for (const nama of readdirSync(dir)) {
    const penuh = join(dir, nama);
    if (statSync(penuh).isDirectory()) berkasSumber(penuh, hasil);
    else if (/\.(tsx?|css)$/.test(nama) && !/\.test\.tsx?$/.test(nama)) hasil.push(penuh);
  }
  return hasil;
}

const semua = berkasSumber(AKAR);

/** Chroma kasar: selisih kanal maksimum. Netral murni = 0. */
function chroma(hex: string): number {
  const bersih = hex.replace('#', '');
  const penuh =
    bersih.length === 3 ? bersih.split('').map((c) => c + c).join('') : bersih.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(penuh.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b);
}

test('tidak ada teks putih di atas gradient terang', () => {
  const pelanggaran: string[] = [];
  for (const berkas of semua) {
    const isi = readFileSync(berkas, 'utf8');
    for (const [i, baris] of isi.split(/\r?\n/).entries()) {
      if (/gradient-(brand|cool|warm)\)\]/.test(baris) && /text-white\b/.test(baris)) {
        pelanggaran.push(`${relative(process.cwd(), berkas)}:${i + 1}`);
      }
    }
  }
  assert.deepEqual(
    pelanggaran,
    [],
    `teks putih di atas gradient terang tidak terbaca. Ganti dengan text-[var(--on-accent)]:\n${pelanggaran.join('\n')}`,
  );
});

test('tombol utama memakai token aksen, bukan warna teks', () => {
  /*
   * Bug aslinya: `.btn-primary { background: var(--text-primary) }`. Mengganti
   * `--accent` jadi tidak berpengaruh apa pun pada tombol, sehingga seluruh
   * aplikasi tetap hitam-putih walau palet sudah berwarna.
   */
  const css = readFileSync(join(AKAR, 'index.css'), 'utf8');
  const awal = css.indexOf('.btn-primary {');
  assert.ok(awal > 0, '.btn-primary tidak ditemukan');
  const blok = css.slice(awal, css.indexOf('\n  }', awal));
  assert.match(blok, /background:\s*var\(--gradient-brand\)/, ".btn-primary harus berlatar gradient brand");
  assert.match(blok, /color:\s*var\(--on-accent\)/, '.btn-primary harus berteks --on-accent');
  assert.doesNotMatch(blok, /var\(--text-primary\)/, '--text-primary bukan aksen');
});

test('gradient brand memakai warna aksen, bukan putih/hitam', () => {
  /*
   * Gradient yang hanya putih→abu membuat "warna" terasa tidak ada walau
   * --accent sudah jingga. Gradient ini dipakai tombol, badge, dan progres.
   *
   * PERINGATAN dari uji mutasi: versi pertama tes ini hanya mencocokkan daftar
   * hex jingga, dan M52 (gradient dikembalikan ke #27272a → #09090b) TIDAK
   * menggigit — tesnya lulus dengan gradient hitam. Karena itu sekarang yang
   * diperiksa adalah SIFAT warnanya: setiap hex di gradient wajib berchroma,
   * bukan sekadar tidak ada di daftar terlarang.
   */
  const css = readFileSync(join(AKAR, 'index.css'), 'utf8');
  for (const nama of ['brand', 'cool', 'warm']) {
    const cocok = css.match(new RegExp(`--gradient-${nama}:\\s*([^;]+);`));
    assert.ok(cocok, `--gradient-${nama} tidak ditemukan`);
    const hex = cocok[1].match(/#[0-9a-f]{3,8}/gi) ?? [];
    assert.ok(hex.length >= 2, `--gradient-${nama} tidak punya dua warna: ${cocok[1].trim()}`);
    for (const h of hex) {
      assert.ok(
        chroma(h) >= 40,
        `--gradient-${nama} memuat warna netral ${h} (chroma ${chroma(h)}); gradient kembali monokrom`,
      );
    }
  }
});
