import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const mobileNav = read('src', 'components', 'layout', 'MobileBottomNav.tsx');
const adminShell = read('src', 'components', 'layout', 'AdminShell.tsx');

/*
 * Navigasi bawah pernah dirender di dalam `.route-enter` yang punya animasi
 * `transform` (rise-in). Elemen ber-transform menjadi containing block untuk
 * `position: fixed`, sehingga nav ikut tergulir dan hilang di tengah halaman.
 * Perbaikannya: render lewat portal ke document.body supaya tidak ada leluhur
 * ber-transform, dan tetap `fixed bottom-0`.
 */
for (const [name, source] of [
  ['pelanggan', mobileNav],
  ['admin', adminShell],
] as const) {
  test(`navigasi bawah ${name} dirender lewat portal ke body`, () => {
    assert.match(source, /createPortal\(/);
    assert.match(source, /document\.body/);
  });

  test(`navigasi bawah ${name} menempel fixed di bawah`, () => {
    assert.match(source, /fixed (inset-x-0 )?bottom-0/);
    assert.match(source, /md:hidden|lg:hidden/);
  });
}
