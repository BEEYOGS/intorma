/**
 * Penjaga: berkas data pelanggan dan artefak uji TIDAK boleh masuk repo.
 *
 * Kenapa ini ada (kejadian nyata): saya menyalin berkas XLSX undangan asli
 * ke repo sebagai `temp-nama.xlsx` untuk menguji fitur impor, lalu
 * `git add -A` pada commit WIP ikut men-stage berkas itu. Berkasnya berisi
 * 452 nama tamu sungguhan. Kebetulan belum ter-push, sehingga bisa
 * dibersihkan dengan `git reset --soft` tanpa menulis ulang riwayat remote.
 *
 * Aturan: data pelanggan tidak pernah masuk repo, sekalipun hanya "sementara
 * untuk tes". Berkas uji harus dibuat di luar repo atau memakai data sintetis.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const akar = process.cwd();

/** Pola berkas yang tidak boleh di-commit. */
const TERLARANG = [
  // Data pelanggan / undangan / pesanan.
  /^temp-.*\.(xlsx|xls|csv|pdf|zip)$/i,
  /^data-undangan.*/i,
  /^undangan.*\.(xlsx|xls|csv)$/i,
  /^pelanggan.*\.(xlsx|xls|csv)$/i,
  /^daftar-nama.*/i,
  // Artefak uji yang pernah lolos ke repo.
  /^bukti-.*\.(png|jpg|jpeg|webp|svg)$/i,
  /^hasil-.*\.(pdf|zip|svg)$/i,
  /^uji-.*\.(svg|pdf|zip)$/i,
  /^final-.*\.(png|svg)$/i,
  /^cek-.*\.html$/i,
  /^ukur-.*\.html$/i,
  /^render.*\.(html|png)$/i,
  /^chrome-shot\.png$/i,
  /^\.extract\//,
  /^\.msg\.txt$/,
  /^\.serve\.mjs$/,
];

test('tidak ada berkas data pelanggan atau artefak uji di index git', () => {
  /*
   * Dibaca dari `git ls-files`, bukan dari disk: berkas di disk memang boleh
   * ada saat menguji, tetapi TIDAK boleh ter-stage.
   */
  const terlacak = execFileSync('git', ['ls-files'], { cwd: akar, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  const pelanggaran = terlacak.filter((f) => TERLARANG.some((pola) => pola.test(f)));
  assert.deepEqual(
    pelanggaran,
    [],
    `berkas ini tidak boleh di-commit (hapus dengan "git rm --cached"):\n  ${pelanggaran.join('\n  ')}`,
  );
});

test('tes sticker memakai data SINTETIS, bukan nama pelanggan', () => {
  /*
   * Berkas tes boleh memuat nama contoh, tetapi tidak boleh memuat bentuk data
   * asli dalam jumlah besar. Penjaga sederhana: setiap berkas tes stiker
   * maksimal memuat 40 literal nama bergelar ("Bp. ", "Ibu. ", "Pdt. ").
   * Data asli 452 nama akan langsung melampaui batas ini.
   */
  const berkas = execFileSync('git', ['ls-files', 'src/lib/sticker/*.test.ts'], { cwd: akar, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  for (const f of berkas) {
    const isi = readFileSync(join(akar, f), 'utf8');
    const gelar = (isi.match(/['"](Bp\.|Bpk\.|Ibu\.|Pdt\.|Ev\.|Ust\.)\s+[A-Z]/g) ?? []).length;
    assert.ok(
      gelar <= 40,
      `${f} memuat ${gelar} literal nama bergelar — terlalu banyak, jangan salin data pelanggan ke tes`,
    );
  }
});

test('.gitignore menutup berkas data lokal dan artefak', () => {
  const ignore = readFileSync(join(akar, '.gitignore'), 'utf8');
  for (const pola of ['.data', 'dist', 'node_modules']) {
    assert.ok(ignore.includes(pola), `.gitignore harus memuat "${pola}"`);
  }
  /* Berkas .env berisi secret: tidak boleh ter-commit. */
  assert.ok(/\.env/.test(ignore), '.gitignore harus menutup berkas .env');
});

test('folder data lokal tidak ikut dilacak bila ada', () => {
  const terlacak = execFileSync('git', ['ls-files'], { cwd: akar, encoding: 'utf8' }).split(/\r?\n/);
  const bocor = terlacak.filter((f) => f.startsWith('.data/'));
  assert.deepEqual(bocor, [], 'isi .data/ adalah data runtime, tidak boleh dilacak');
  if (existsSync(join(akar, '.data'))) {
    /* Sanity check: foldernya memang ada, jadi penjaga ini relevan. */
    assert.ok(true);
  }
});
