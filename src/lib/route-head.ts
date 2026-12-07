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
 * Fungsi murni DOM agar bisa dipakai shell Vue maupun React.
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

export function applyRouteMetaForPath(pathname: string, doc: Document = document): void {
  applyRouteMeta(getRouteMeta(pathname), doc);
}
