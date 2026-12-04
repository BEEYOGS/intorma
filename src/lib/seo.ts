import { useEffect } from 'react';
import { getRouteMeta, type RouteMeta } from './route-meta';

function upsertMeta(doc: Document, attr: 'name' | 'property', key: string, content: string): void {
  let el = doc.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute(attr, key);
    doc.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Terapkan metadata rute ke `<head>` (judul, deskripsi, OG, robots).
 * Dipisah dari hook agar bisa dipanggil manual saat prerender.
 */
export function applyRouteMeta(meta: RouteMeta, doc: Document = document): void {
  doc.title = meta.title;
  upsertMeta(doc, 'name', 'description', meta.description);
  upsertMeta(doc, 'property', 'og:title', meta.title);
  upsertMeta(doc, 'property', 'og:description', meta.description);

  if (meta.noindex) {
    upsertMeta(doc, 'name', 'robots', 'noindex, nofollow');
  } else {
    doc.head.querySelector('meta[name="robots"]')?.remove();
  }
}

/** Sinkronkan metadata setiap pathname berubah. */
export function useRouteMeta(pathname: string): void {
  useEffect(() => {
    applyRouteMeta(getRouteMeta(pathname));
  }, [pathname]);
}
