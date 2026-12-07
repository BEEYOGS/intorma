/** Rute yang dirender shell Vue; rute lain ditangani aplikasi React. */
export const VUE_ROUTES = new Set(['/', '/katalog', '/ulasan', '/faq']);

export function normalizePath(pathname: string): string {
  if (pathname === '/index.html') return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname || '/';
}
