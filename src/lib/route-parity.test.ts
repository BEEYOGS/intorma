import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getRouteMeta } from './route-meta';

const root = process.cwd();
const appTsx = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const alatTsx = fs.readFileSync(path.join(root, 'src/pages/customer/AlatPage.tsx'), 'utf8');

const SKIP_PUBLIC_DIRS = new Set([
  'admin',
  'api',
  '_components',
  '_lib',
  'nota',
  'lacak',
  'acc',
  'chat',
  'track',
]);

// Alias / folder khusus Next.js yang di Vite dilayani lewat rute berbeda.
const SKIP_ADMIN_DIRS = new Set([
  '_components',
  'pesanan', // di Vite: /admin/pesanan (tanpa subrute [code])
  'desain', // alias Next.js untuk /admin/studio
  'owner', // alias Next.js untuk /admin/pemilik
]);

function hasRouteInAppTsx(route: string): boolean {
  return appTsx.includes(`'${route}'`);
}

test('seluruh halaman publik di app/*/page.tsx tersedia di Vite src/App.tsx', () => {
  const missing: string[] = [];
  for (const entry of fs.readdirSync(path.join(root, 'app'), { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_PUBLIC_DIRS.has(entry.name)) continue;
    const pageFile = path.join(root, 'app', entry.name, 'page.tsx');
    if (!fs.existsSync(pageFile)) continue;
    const route = `/${entry.name}`;
    if (!hasRouteInAppTsx(route)) missing.push(route);
  }
  assert.deepEqual(
    missing,
    [],
    `halaman publik berikut ada di app/ tetapi belum di-route di src/App.tsx (akan 404 di produksi Vite):\n${missing.join('\n')}`,
  );
});

test('seluruh halaman admin di app/admin/*/page.tsx tersedia di Vite src/App.tsx', () => {
  const missing: string[] = [];
  for (const entry of fs.readdirSync(path.join(root, 'app/admin'), { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_ADMIN_DIRS.has(entry.name)) continue;
    const pageFile = path.join(root, 'app/admin', entry.name, 'page.tsx');
    if (!fs.existsSync(pageFile)) continue;
    const route = `/admin/${entry.name}`;
    if (!hasRouteInAppTsx(route)) missing.push(route);
  }
  assert.deepEqual(
    missing,
    [],
    `halaman admin berikut ada di app/admin/ tetapi belum di-route di src/App.tsx (akan 404 di produksi Vite):\n${missing.join('\n')}`,
  );
});

test('seluruh kartu di Hub Alat Cetak (/alat) menunjuk ke rute valid di src/App.tsx', () => {
  const hrefs = [...alatTsx.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.equal(hrefs.length, 18, `diharapkan 18 kartu di PUBLIC_TOOLS, ditemukan ${hrefs.length}`);
  const dead = hrefs.filter((href) => !hasRouteInAppTsx(href));
  assert.deepEqual(dead, [], `tautan mati di AlatPage.tsx:\n${dead.join('\n')}`);
});

test('public/sitemap.xml hanya memuat rute publik valid di App.tsx yang boleh diindeks', () => {
  const xml = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
  const locs = [...xml.matchAll(/<loc>https:\/\/in-torma\.vercel\.app(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 25, `diharapkan >= 25 URL di sitemap.xml, ditemukan ${locs.length}`);
  assert.equal(new Set(locs).size, locs.length, 'public/sitemap.xml tidak boleh memuat URL duplikat');
  for (const route of locs) {
    assert.ok(hasRouteInAppTsx(route), `URL sitemap ${route} tidak ditemukan di src/App.tsx`);
    const meta = getRouteMeta(route);
    assert.ok(!meta.noindex, `URL sitemap ${route} bertanda noindex di route-meta.ts`);
  }
  const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8');
  assert.match(robots, /Sitemap:\s*https:\/\/in-torma\.vercel\.app\/sitemap\.xml/);
});
