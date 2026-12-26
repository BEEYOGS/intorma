/**
 * Content-Security-Policy aplikasi.
 *
 * Kenapa ada: helmet selama ini mematikan CSP ("diurus Vercel"), tetapi
 * `vercel.json` tidak pernah mengirimnya - jadi SPA berjalan tanpa CSP sama
 * sekali. Kebijakan di sini adalah satu-satunya sumber kebenaran; nilai untuk
 * `vercel.json` (HTML statis di produksi) dijaga sama oleh tes paritas.
 *
 * Prinsip:
 * - Produksi ketat: tanpa `unsafe-inline`/`unsafe-eval` untuk skrip. Skrip tema
 *   di `index.html` dipindah ke `public/theme-init.js` supaya tidak butuh hash.
 * - `style-src 'unsafe-inline'` dipertahankan karena React memakai atribut
 *   `style` (progres bar, lebar dinamis). Ini tradeoff yang dicatat, bukan lupa.
 * - Google Fonts masih dimuat dari `index.html`, jadi domainnya diizinkan
 *   untuk CSS dan berkas font.
 * - Dev perlu pelonggaran untuk HMR Vite (skrip inline, websocket, eval).
 */

export const CSP_HEADER = 'Content-Security-Policy';

export type CspMode = 'production' | 'development';

const PRODUCTION: Record<string, string[]> = {
  'default-src': ["'self'"],
  'base-uri': ["'self'"],
  'object-src': ["'none'"],
  'frame-ancestors': ["'none'"],
  'form-action': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
  'img-src': ["'self'", 'data:', 'blob:'],
  'connect-src': ["'self'"],
  'frame-src': [
    "'self'",
    'https://www.photopea.com',
    'https://excalidraw.com',
    'https://app.diagrams.net',
    'https://svgomg.net',
  ],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
};

const DEVELOPMENT: Record<string, string[]> = {
  ...PRODUCTION,
  'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
  'connect-src': ["'self'", 'ws:', 'wss:', 'http:', 'https:'],
  'worker-src': ["'self'", 'blob:'],
};

export function buildCsp(mode: CspMode): string {
  const directives = mode === 'production' ? PRODUCTION : DEVELOPMENT;
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
