import { useEffect } from 'react';
import { getRouteMeta, type RouteMeta } from './route-meta';

const SITE_ORIGIN = 'https://in-torma.vercel.app';
const LD_SCRIPT_ID = 'intorma-local-business-ld';

export const LOCAL_BUSINESS_LD = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'in.torma',
  description: 'Studio desain dan percetakan digital presisi di Singkawang.',
  url: SITE_ORIGIN,
  image: `${SITE_ORIGIN}/pwa-512x512.png`,
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Singkawang',
    addressRegion: 'Kalimantan Barat',
    addressCountry: 'ID',
  },
  areaServed: 'Kalimantan Barat',
} as const;

function upsertLocalBusinessLd(doc: Document): void {
  if (doc.head.querySelector(`script#${LD_SCRIPT_ID}`)) return;
  const el = doc.createElement('script');
  el.setAttribute('id', LD_SCRIPT_ID);
  el.setAttribute('type', 'application/ld+json');
  el.textContent = JSON.stringify(LOCAL_BUSINESS_LD);
  doc.head.appendChild(el);
}

function upsertMeta(doc: Document, attr: 'name' | 'property', key: string, content: string): void {
  let el = doc.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute(attr, key);
    doc.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(doc: Document, href: string): void {
  let el = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = doc.createElement('link');
    el.setAttribute('rel', 'canonical');
    doc.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function canonicalUrlForPath(pathname: string): string {
  let clean = (pathname || '/').split('?')[0].split('#')[0];
  if (!clean.startsWith('/')) clean = `/${clean}`;
  if (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
  return `${SITE_ORIGIN}${clean}`;
}

/**
 * Terapkan metadata rute ke `<head>` (judul, deskripsi, OG, Twitter, canonical, robots).
 * Dipisah dari hook agar bisa dipanggil manual saat prerender.
 */
export function applyRouteMeta(meta: RouteMeta, doc: Document = document, pathname?: string): void {
  doc.title = meta.title;
  upsertMeta(doc, 'name', 'description', meta.description);
  upsertMeta(doc, 'property', 'og:title', meta.title);
  upsertMeta(doc, 'property', 'og:description', meta.description);
  upsertMeta(doc, 'name', 'twitter:title', meta.title);
  upsertMeta(doc, 'name', 'twitter:description', meta.description);

  if (meta.noindex) {
    upsertMeta(doc, 'name', 'robots', 'noindex, nofollow');
    doc.head.querySelector('link[rel="canonical"]')?.remove();
    doc.head.querySelector('meta[property="og:url"]')?.remove();
    doc.head.querySelector(`script#${LD_SCRIPT_ID}`)?.remove();
  } else {
    doc.head.querySelector('meta[name="robots"]')?.remove();
    upsertLocalBusinessLd(doc);
    if (pathname) {
      const url = canonicalUrlForPath(pathname);
      upsertCanonical(doc, url);
      upsertMeta(doc, 'property', 'og:url', url);
    }
  }
}

/** Sinkronkan metadata setiap pathname berubah. */
export function useRouteMeta(pathname: string): void {
  useEffect(() => {
    applyRouteMeta(getRouteMeta(pathname), document, pathname);
  }, [pathname]);
}
