import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const shell = fs.readFileSync(
  path.join(root, 'src', 'components', 'layout', 'AdminShell.tsx'),
  'utf8',
);

/*
 * Tombol tutup sidebar mobile absolut di kanan-atas (right-3 top-3, 28px),
 * jadi ia menempati ±12–40px dari tepi kanan. Badge peran workspace ada di
 * baris header dengan `px-2` (8px) dan lebar 32px → tepi kanannya ±40px.
 * Tanpa ruang tambahan keduanya bertumpuk persis. Padding kanan 48px
 * (pr-12) hanya di layar < lg memindahkan badge keluar area tombol tutup.
 */
test('badge peran sidebar mobile tidak menimpa tombol tutup', () => {
  assert.match(shell, /px-2 pr-12 lg:pr-2/);
});

test('tombol tutup sidebar mobile punya target sentuh dan label aksesibel', () => {
  assert.match(shell, /aria-label="Tutup menu admin"/);
  assert.match(shell, /before:-inset-2/);
});
