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

test('AdminOrdersPage, AdminStudioPage, spk-intelligence, dan spk-engine menjaga trim workflow dari nilai undefined', () => {
  for (const rel of [
    'src/pages/admin/AdminOrdersPage.tsx',
    'src/pages/admin/AdminStudioPage.tsx',
    'src/lib/spk-intelligence.ts',
    'src/lib/spk-engine.ts',
  ]) {
    const src = read(rel);
    assert.doesNotMatch(
      src,
      /(?:order\.workflow|wf)\.(?:designer|folder_url|preflight_note|design_note)\.trim\(/,
      `${rel} tidak boleh memanggil .trim() langsung pada field workflow tanpa penjaga nullish`,
    );
  }
});

test('label sidebar admin ringkas (<= 19 karakter) agar tidak terpotong di lebar 208px', () => {
  const terlaluPanjang = ADMIN_NAV.filter((item) => item.label.length > 19).map(
    (item) => `${item.key}: "${item.label}" (${item.label.length})`,
  );
  assert.deepEqual(terlaluPanjang, [], `label sidebar terlalu panjang:\n${terlaluPanjang.join('\n')}`);
});

test('BankLogo aman terhadap prop bank undefined/null', () => {
  const bankLogo = read('src/components/ui/BankLogo.tsx');
  assert.match(bankLogo, /String\(bank \?\? ''\)\.toLowerCase\(\)/);
});

test('AdminReviewsPage merender 5 bintang dengan dukungan setengah bintang pecahan', () => {
  const reviews = read('src/pages/admin/AdminReviewsPage.tsx');
  assert.doesNotMatch(reviews, /Array\.from\(\{\s*length:\s*rev\.rating\s*\}\)/);
  assert.match(reviews, /value >= idx \+ 0\.5/);
});
