/**
 * Penjaga UI `/admin/absen`: setelah status `sudah_pulang`, halaman tidak boleh
 * menawarkan tombol "Absen Masuk Kerja" lagi. Sebelum perbaikan, cabang terakhir
 * ternary menampilkan tombol clock_in untuk SEMUA status selain sudah_masuk/istirahat,
 * termasuk sudah_pulang — sehingga pengguna bisa absen masuk dua kali di hari yang sama.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const page = readFileSync(join(process.cwd(), 'src/pages/admin/AdminAbsenPage.tsx'), 'utf8').replace(/\r\n/g, '\n');

test('AdminAbsenPage hanya menampilkan tombol Absen Masuk saat belum_masuk', () => {
  assert.match(
    page,
    /status === 'belum_masuk' \? \(\s*<button[\s\S]{0,500}clock\('clock_in'\)/,
    'tombol clock_in wajib berada di cabang status belum_masuk',
  );
  assert.match(
    page,
    /Absensi hari ini selesai/,
    'status sudah_pulang wajib menampilkan pesan selesai, bukan tombol masuk lagi',
  );
  assert.doesNotMatch(
    page,
    /\}\s*:\s*\(\s*<button\s+type="button"\s+disabled=\{busy\}\s+onClick=\{\(\) => void clock\('clock_in'\)\}/,
    'tidak boleh ada cabang fallback yang menampilkan tombol clock_in untuk semua status lain',
  );
});
