/**
 * Penjaga tata letak shell admin Next.js di layar sempit.
 *
 * Grid `.shell` tanpa `min-w-0` pada `<aside>` membiarkan menu horizontal
 * (`nav overflow-x-auto`, tautan `shrink-0`) menentukan lebar kolom grid,
 * sehingga halaman admin melebar ~5.100px pada 320–390px. Diukur di Chromium:
 * sebelum perbaikan `scrollWidth` 5.144px di 390px; sesudahnya sama dengan
 * lebar viewport dan menu tetap bisa digeser horizontal.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const shell = readFileSync(join(process.cwd(), 'app/_components/NextAdminShell.tsx'), 'utf8').replace(
  /\r\n/g,
  '\n',
);

test('aside shell admin Next bisa menyusut di layar sempit agar menu tidak memaksa lebar halaman', () => {
  assert.match(shell, /<div className="shell grid gap-6 py-6 md:grid-cols-\[220px_1fr\]">/);
  assert.match(
    shell,
    /<aside className="flex min-w-0 flex-col gap-2">/,
    'aside wajib min-w-0 agar tautan nav shrink-0 tidak memperlebar kolom grid',
  );
  assert.match(shell, /<main className="min-w-0 space-y-6">/);
  assert.match(
    shell,
    /<nav className="flex gap-1 overflow-x-auto md:flex-col"/,
    'menu tetap dapat digulir horizontal di layar sempit',
  );
});
