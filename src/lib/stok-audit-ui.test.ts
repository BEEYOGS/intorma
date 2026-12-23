/**
 * Penjaga wiring laporan audit stok di UI.
 *
 * `stok-audit.ts` hanya berguna bila laporan dari server benar-benar dibaca
 * dan ditampilkan halaman inventaris, bukan hanya dihitung lalu dibuang.
 * Konvensi repo: sumber dibaca sebagai kebenaran untuk wiring UI.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('klien inventory mengetik laporan audit dari server', () => {
  const api = baca('src/lib/api.ts');
  assert.match(api, /import type \{ LaporanMutasi \} from '\.\/stok-audit'/);
  assert.match(
    api,
    /adminGetInventory: \(\) =>\s*requestJson<\{ items: InventoryItem\[\]; movements: InventoryMovement\[\]; audit: LaporanMutasi \}>/,
  );
});

test('halaman inventaris menyimpan dan menampilkan temuan audit', () => {
  const page = baca('src/pages/admin/AdminInventoryPage.tsx');
  assert.match(page, /import type \{ LaporanMutasi \} from '\.\.\/\.\.\/lib\/stok-audit'/);
  assert.match(page, /const \[audit, setAudit\] = useState<LaporanMutasi>/);
  assert.match(page, /setAudit\(response\.audit\)/);
  assert.match(page, /Catatan stok konsisten/);
  assert.match(page, /catatan stok tidak konsisten/);
  assert.match(page, /audit\.temuan\.slice\(0, 5\)\.map/);
  assert.match(page, /temuan\.ringkasan/);
  assert.match(page, /temuan\.errors\.join/);
});
