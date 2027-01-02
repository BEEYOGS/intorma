/**
 * Penjaga null-safety field workflow.designer/folder_url di halaman operasional
 * admin serta batas panjang label sidebar (208px) agar tidak terpotong elipsis.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ADMIN_NAV } from '../components/layout/admin-nav';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('AdminOrdersPage dan AdminStudioPage menjaga trim workflow.designer/folder_url dari nilai undefined', () => {
  for (const rel of [
    'src/pages/admin/AdminOrdersPage.tsx',
    'src/pages/admin/AdminStudioPage.tsx',
  ]) {
    const src = read(rel);
    assert.doesNotMatch(
      src,
      /\.workflow\.designer\.trim\(/,
      `${rel} tidak boleh memanggil .workflow.designer.trim() tanpa penjaga nullish`,
    );
    assert.doesNotMatch(
      src,
      /\.workflow\.folder_url\.trim\(/,
      `${rel} tidak boleh memanggil .workflow.folder_url.trim() tanpa penjaga nullish`,
    );
  }
});

test('label sidebar admin ringkas (<= 19 karakter) agar tidak terpotong di lebar 208px', () => {
  const terlaluPanjang = ADMIN_NAV.filter((item) => item.label.length > 19).map(
    (item) => `${item.key}: "${item.label}" (${item.label.length})`,
  );
  assert.deepEqual(terlaluPanjang, [], `label sidebar terlalu panjang:\n${terlaluPanjang.join('\n')}`);
});
