/**
 * Penjaga kurva gerak — Apple Human Interface Guidelines.
 *
 * Kutipan HIG yang relevan: "Smooth, natural easing (no bounce unless
 * system-like). Motion should explain hierarchy, not decorate."
 *
 * `--motion-ease` saat ini `cubic-bezier(0.16, 1, 0.3, 1)`. Itu KURVA
 * MENDEKATI TARGET (decelerate) dan sedang menjadi gaya default web 2024+,
 * bukan kurva bawaan iOS. iOS memakai dua kurva sistem:
 *
 *   - UIViewAnimationCurveEaseInOut (default UIKit):
 *       cubic-bezier(0.42, 0, 0.58, 1)
 *   - `UIView.AnimationCurve.easeOut` pada sheet/transisi:
 *       cubic-bezier(0, 0, 0.58, 1)
 *
 * Tes ini mengunci dua hal yang bisa DIUKUR dari teks CSS, bukan selera:
 *
 *   1. Tidak ada overshoot. Bila salah satu koordinat-Y melewati 1 (atau
 *      turun di bawah 0), kurva memantul. HIG melarang itu kecuali meniru
 *      gerak sistem.
 *   2. Bentuk kurvanya memang "ease-out" sistem: mempercepat lebih dulu,
 *      lalu melambat. Diukur dengan membandingkan progres kurva pada t=0.15
 *      dan t=0.85 — kurva ease-out harus sudah melewati 15% di awal dan
 *      hampir selesai di akhir.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8');

/** Ambil nilai token tertentu dari kedua blok tema. */
function token(nama: string): string {
  const m = css.match(new RegExp(`${nama}\\s*:\\s*([^;]+);`));
  assert.ok(m, `token ${nama} tidak ditemukan di index.css`);
  return m[1].trim();
}

/** Parse `cubic-bezier(a, b, c, d)`. */
function bezier(nilai: string): [number, number, number, number] {
  const m = nilai.match(/cubic-bezier\(\s*([\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*([\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
  assert.ok(m, `bukan cubic-bezier: ${nilai}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
}

/** Selesaikan x(t) = target lewat bagi dua, lalu kembalikan y(t). */
function progres(kurva: [number, number, number, number], target: number): number {
  const [x1, y1, x2, y2] = kurva;
  const x = (t: number) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t ** 2 * x2 + t ** 3;
  const y = (t: number) => 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t ** 2 * y2 + t ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (x(mid) < target) lo = mid;
    else hi = mid;
  }
  return y((lo + hi) / 2);
}

const kurva = bezier(token('--motion-ease'));

test('kurva gerak tidak memantul (HIG: no bounce)', () => {
  const [, y1, , y2] = kurva;
  assert.ok(
    y1 >= 0 && y1 <= 1,
    `kontrol Y pertama ${y1} di luar [0,1] — kurva memantul di awal`,
  );
  assert.ok(
    y2 >= 0 && y2 <= 1,
    `kontrol Y kedua ${y2} di luar [0,1] — kurva memantul di akhir (overshoot)`,
  );
  /*
   * Overshoot bisa muncul walau kontrol di dalam [0,1]? Tidak untuk kubik
   * Bezier dengan dua kontrol monotonik, tetapi nilai y di luar rentang tetap
   * diperiksa di 100 titik agar klaim ini tidak bergantung pada teori.
   */
  for (let i = 0; i <= 100; i++) {
    const v = progres(kurva, i / 100);
    assert.ok(v >= -0.001 && v <= 1.001, `kurva keluar dari [0,1] pada t=${i / 100}: ${v.toFixed(4)}`);
  }
});

test('kurva gerak adalah ease-out sistem, bukan kurva "hampir instan"', () => {
  /*
   * Decelerate kuat (mis. cubic-bezier(0.16,1,0.3,1)) sudah menyelesaikan
   * >40% animasi pada 15% waktu — terasa "melompat". Kurva sistem iOS
   * menyelesaikan ~10-25% pada titik itu.
   */
  const p15 = progres(kurva, 0.15);
  assert.ok(
    p15 > 0.02 && p15 < 0.34,
    `progres pada 15% waktu = ${(p15 * 100).toFixed(0)}% — di luar rentang ease-out sistem (2-34%)`,
  );
  const p85 = progres(kurva, 0.85);
  assert.ok(
    p85 > 0.8 && p85 < 1.001,
    `progres pada 85% waktu = ${(p85 * 100).toFixed(0)}% — kurva melambat terlalu awal`,
  );
  /* Monoton naik: gerak tidak boleh mundur di tengah jalan. */
  let sebelum = -1;
  for (let i = 0; i <= 100; i++) {
    const v = progres(kurva, i / 100);
    assert.ok(v >= sebelum - 0.001, `kurva tidak monoton pada t=${i / 100}`);
    sebelum = v;
  }
});

test('setiap animasi dekoratif punya jalan keluar untuk reduced-motion', () => {
  /*
   * HIG & WCAG 2.3.3: gerak harus bisa dihentikan. `prefers-reduced-motion`
   * WAJIB menetralkan semua animasi & transisi, bukan hanya sebagian.
   */
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, 'tidak ada blok reduced-motion');
  const blok = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n  \}/);
  assert.ok(blok, 'blok reduced-motion tidak terbaca');
  const isi = blok[1];
  assert.match(isi, /animation-duration:\s*0\.01ms/, 'animation-duration tidak dinetralkan');
  assert.match(isi, /transition-duration:\s*0\.01ms/, 'transition-duration tidak dinetralkan');
  assert.match(isi, /animation-iteration-count:\s*1/, 'animasi masih berulang tanpa henti');
});
