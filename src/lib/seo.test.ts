import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { applyRouteMeta, LOCAL_BUSINESS_LD } from './seo';

class FakeEl {
  attrs = new Map<string, string>();
  textContent = '';
  constructor(
    public tagName: string,
    private onRemove: () => void,
  ) {}
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  remove() {
    this.onRemove();
  }
}

function createFakeDoc() {
  const children: FakeEl[] = [];
  const match = (el: FakeEl, sel: string): boolean => {
    const meta = /^meta\[(name|property)="([^"]+)"\]$/.exec(sel);
    if (meta) return el.tagName === 'meta' && el.getAttribute(meta[1]) === meta[2];
    if (sel === 'link[rel="canonical"]') {
      return el.tagName === 'link' && el.getAttribute('rel') === 'canonical';
    }
    const byId = /^([a-z]+)#([A-Za-z0-9_-]+)$/.exec(sel);
    if (byId) return el.tagName === byId[1] && el.getAttribute('id') === byId[2];
    return false;
  };
  const doc = {
    title: '',
    head: {
      querySelector(sel: string) {
        return children.find((c) => match(c, sel)) ?? null;
      },
      appendChild(el: FakeEl) {
        children.push(el);
      },
    },
    createElement(tag: string) {
      const el = new FakeEl(tag, () => {
        const idx = children.indexOf(el);
        if (idx >= 0) children.splice(idx, 1);
      });
      return el;
    },
  };
  return doc as unknown as Document;
}

test('applyRouteMeta menyinkronkan OG, Twitter, canonical, dan menghapus robots untuk rute publik', () => {
  const doc = createFakeDoc();
  applyRouteMeta(
    { title: 'Paket — in.torma', description: 'Daftar paket cetak.' },
    doc,
    '/paket/?utm=wa#top',
  );
  assert.equal(doc.title, 'Paket — in.torma');
  assert.equal(doc.head.querySelector('meta[name="description"]')?.getAttribute('content'), 'Daftar paket cetak.');
  assert.equal(doc.head.querySelector('meta[property="og:title"]')?.getAttribute('content'), 'Paket — in.torma');
  assert.equal(doc.head.querySelector('meta[name="twitter:title"]')?.getAttribute('content'), 'Paket — in.torma');
  assert.equal(doc.head.querySelector('meta[property="og:url"]')?.getAttribute('content'), 'https://in-torma.vercel.app/paket');
  assert.equal(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href'), 'https://in-torma.vercel.app/paket');
  assert.equal(doc.head.querySelector('meta[name="robots"]'), null);
});

test('applyRouteMeta memasang noindex dan menghapus canonical/og:url pada rute privat, lalu memulihkannya saat kembali publik', () => {
  const doc = createFakeDoc();
  applyRouteMeta({ title: 'Beranda', description: 'Desc' }, doc, '/');
  assert.equal(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href'), 'https://in-torma.vercel.app/');

  applyRouteMeta({ title: 'Admin', description: 'Konsol', noindex: true }, doc, '/admin/keuangan');
  assert.equal(doc.head.querySelector('meta[name="robots"]')?.getAttribute('content'), 'noindex, nofollow');
  assert.equal(doc.head.querySelector('link[rel="canonical"]'), null);
  assert.equal(doc.head.querySelector('meta[property="og:url"]'), null);

  applyRouteMeta({ title: 'Alat', description: 'Hub alat' }, doc, '/alat/');
  assert.equal(doc.head.querySelector('meta[name="robots"]'), null);
  assert.equal(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href'), 'https://in-torma.vercel.app/alat');
  assert.equal(doc.head.querySelector('meta[property="og:url"]')?.getAttribute('content'), 'https://in-torma.vercel.app/alat');
  const ld = doc.head.querySelector('script#intorma-local-business-ld');
  assert.ok(ld, 'JSON-LD LocalBusiness harus hadir pada rute publik');
  assert.equal(ld.getAttribute('type'), 'application/ld+json');
  assert.deepEqual(JSON.parse(ld.textContent ?? ''), LOCAL_BUSINESS_LD);

  applyRouteMeta({ title: 'Portal', description: 'Privat', noindex: true }, doc, '/portal');
  assert.equal(doc.head.querySelector('script#intorma-local-business-ld'), null);
});

test('vercel.json mengatur Cache-Control immutable untuk /assets dan revalidate untuk /sw.js', () => {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const headerOf = (source: string, key: string) =>
    cfg.headers.find((entry) => entry.source === source)?.headers.find((h) => h.key === key)?.value;

  assert.equal(headerOf('/assets/(.*)', 'Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(headerOf('/sw.js', 'Cache-Control'), 'public, max-age=0, must-revalidate');
  assert.match(headerOf('/sitemap.xml', 'Cache-Control') ?? '', /max-age=3600/);
  assert.match(headerOf('/robots.txt', 'Cache-Control') ?? '', /max-age=3600/);
});
