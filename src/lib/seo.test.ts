import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRouteMeta } from './seo';

class FakeEl {
  attrs = new Map<string, string>();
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
});
