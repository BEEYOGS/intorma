/**
 * Penjaga hero beranda: pencarian cepat + pintasan harus benar-benar
 * meneruskan pengguna ke halaman yang tepat.
 *
 * Kenapa tes ini ada. Hero beranda baru menambahkan kotak pencarian yang
 * mengirim kata kunci ke katalog lewat `?q=` dan empat pintasan cepat. Logika
 * kecil seperti ini mudah rusak diam-diam (mis. query tidak di-encode, atau
 * `navigate` hilang), tanpa `tsc` maupun tes browser menangkapnya.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const home = fs
  .readFileSync(path.join(root, 'src/pages/customer/HomePage.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

test('pencarian hero meneruskan kata kunci ke katalog lewat ?q= yang di-encode', () => {
  assert.match(home, /const \{ bootstrap, navigate \} = useApp\(\);/);
  assert.match(home, /navigate\(q \? '\/katalog\?q=' \+ encodeURIComponent\(q\) : '\/katalog'\)/);
  assert.match(home, /role="search"/);
  assert.match(home, /aria-label="Cari layanan"/);
});

test('empat pintasan cepat menunjuk rute yang ada', () => {
  for (const href of ['/order', '/kalkulator', '/lacak', '/katalog']) {
    assert.ok(home.includes(`href: '${href}'`), `pintasan ${href} hilang dari beranda`);
  }
});
