/**
 * Penjaga overflow nyata dari matriks layout sisa route (Chromium/CDP, 320/390/768/1280):
 * - `/varian/a` melebar 334px pada 320px karena daftar tab filter tidak boleh membungkus.
 * - `/nota/:code` melebar 769px pada 768px karena bilah aksi memakai `sm:px-0`;
 *   tombol `comfort-target::before` (inset -2px) menempel tepat di tepi kanan viewport.
 *
 * Ambang 826px = lebar kertas 210mm (793,7px @96dpi) + 2 x 16px gutter.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('tab filter Varian A boleh membungkus di 320px dan tetap 44px', () => {
  const source = baca('src/pages/customer/HomeVariants.tsx');
  const varianA = source.slice(source.indexOf('export function HomeVariantA'), source.indexOf('export function HomeVariantB'));
  assert.ok(varianA.length > 0, 'HomeVariantA harus ditemukan');
  assert.match(
    varianA,
    /<div className="flex flex-wrap gap-1\.5" role="tablist"/,
    'tablist wajib flex-wrap agar empat tab tidak melebarkan halaman 320px',
  );
  assert.match(
    varianA,
    /'inline-flex min-h-11 items-center rounded-full px-4 py-1\.5 text-\[13px\] font-medium transition-colors '/,
    'tombol tab minimal 44px dan tetap sejajar vertikal',
  );
  assert.doesNotMatch(varianA, /className="flex gap-1\.5" role="tablist"/);
});

test('bilah aksi nota mempertahankan padding sampai kertas 210mm muat', () => {
  const page = baca('src/pages/customer/NotaPage.tsx');
  // Dua wadah: bilah aksi atas dan wadah formulir ulasan di bawah nota.
  assert.equal(
    (page.match(/px-4 min-\[826px\]:px-0/g) ?? []).length,
    2,
    'kedua wadah nota harus px-4 lalu px-0 hanya mulai 826px',
  );
  assert.doesNotMatch(
    page,
    /max-w-\[210mm\][^"]*\bsm:px-0/,
    'sm:px-0 membuat tombol flush di tepi 768px dan ::before comfort-target meluber 1px',
  );
});
