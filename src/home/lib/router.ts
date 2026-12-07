import { reactive } from 'vue';
import { applyRouteMetaForPath } from '../../lib/route-head';
import { normalizePath, VUE_ROUTES } from './routes';

export { normalizePath, VUE_ROUTES };

export const route = reactive({
  pathname: normalizePath(window.location.pathname),
  search: window.location.search,
});

function commit(url: URL): void {
  route.pathname = normalizePath(url.pathname);
  route.search = url.search;
  applyRouteMetaForPath(route.pathname);
}

function scrollToHash(hash: string): void {
  if (!hash) return;
  const target = document.getElementById(hash.slice(1));
  target?.scrollIntoView({ block: 'start' });
}

function onClick(event: MouseEvent): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  const anchor = (event.target as Element | null)?.closest('a');
  if (!anchor) return;
  if (anchor.target && anchor.target !== '_self') return;
  if (anchor.hasAttribute('download')) return;

  const href = anchor.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('//')) return;

  const url = new URL(anchor.href, window.location.origin);
  if (url.origin !== window.location.origin) return;

  const nextPath = normalizePath(url.pathname);
  if (!VUE_ROUTES.has(nextPath)) return;

  event.preventDefault();

  if (nextPath === route.pathname && url.search === route.search) {
    scrollToHash(url.hash);
    return;
  }

  window.history.pushState({}, '', url.pathname + url.search + url.hash);
  commit(url);
  if (url.hash) window.requestAnimationFrame(() => scrollToHash(url.hash));
}

/** Navigasi aman dari komponen tanpa anchor: Vue route tanpa reload, React route dengan reload. */
export function navigate(href: string): void {
  const url = new URL(href, window.location.origin);
  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);
    return;
  }
  const nextPath = normalizePath(url.pathname);
  if (!VUE_ROUTES.has(nextPath)) {
    window.location.assign(url.href);
    return;
  }
  if (nextPath === route.pathname && url.search === route.search) {
    scrollToHash(url.hash);
    return;
  }
  window.history.pushState({}, '', url.pathname + url.search + url.hash);
  commit(url);
  if (url.hash) window.requestAnimationFrame(() => scrollToHash(url.hash));
}

export function startRouter(): void {
  commit(new URL(window.location.href));
  window.addEventListener('popstate', () => commit(new URL(window.location.href)));
  document.addEventListener('click', onClick);
}
