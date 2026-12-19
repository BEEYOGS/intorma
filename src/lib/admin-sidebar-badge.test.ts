/**
 * Penjaga lencana peran di sidebar admin.
 *
 * Pemilik meminta lencana teks peran ("Owner / Pemilik" dkk.) diganti ikon.
 * Tes ini membaca sumber karena lencana itu murni markup: tanpa tes, lencana
 * teks bisa kembali tanpa `tsc` atau tes lain menangkapnya.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const shell = fs
  .readFileSync(path.join(root, 'src/components/layout/AdminShell.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

test('lencana peran di sidebar diganti ikon, bukan teks', () => {
  // Teks peran tidak lagi dirender langsung sebagai isi tautan.
  assert.doesNotMatch(shell, />\s*\{ROLE_LABELS\[workspaceRole\]\}\s*</);
  // Ikon per peran dipilih dari peta, dan nama peran tetap tersedia untuk aksesibilitas.
  assert.match(shell, /const ROLE_ICONS: Record<RoleKey, React\.ComponentType/);
  assert.match(shell, /const RoleIcon = ROLE_ICONS\[workspaceRole\];/);
  assert.match(shell, /aria-label=\{`Ganti workspace, sekarang \$\{ROLE_LABELS\[workspaceRole\]\}/);
  // Tautan tetap berukuran sentuh memadai (32px + area ::before = 44px).
  assert.match(shell, /className="relative inline-flex size-8 items-center justify-center rounded-full/);
  assert.match(shell, /before:-inset-1\.5 before:content-\[''\]/);
});
