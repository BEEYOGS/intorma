/**
 * Penjaga Content-Security-Policy.
 *
 * Sebelum putaran ini tidak ada CSP sama sekali: helmet mematikannya dengan
 * alasan "diurus Vercel", tetapi `vercel.json` hanya mengirim X-Frame-Options,
 * nosniff, Referrer-Policy, Permissions-Policy, dan HSTS. Kebijakan sekarang
 * hidup di `server/lib/csp.ts`; tes ini memastikan kebijakannya tetap ketat,
 * `vercel.json` tidak menyimpang, dan tidak ada skrip inline yang memaksa
 * `unsafe-inline`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCsp, CSP_HEADER } from './lib/csp';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

function direkitif(policy: string, nama: string): string {
  return (
    policy
      .split('; ')
      .find((bagian) => bagian.startsWith(`${nama} `) || bagian === nama) ?? ''
  );
}

test('CSP produksi ketat: tanpa unsafe-inline/eval untuk skrip, tanpa object', () => {
  const policy = buildCsp('production');
  assert.equal(direkitif(policy, 'default-src'), "default-src 'self'");
  assert.equal(direkitif(policy, 'script-src'), "script-src 'self'");
  assert.equal(direkitif(policy, 'object-src'), "object-src 'none'");
  assert.equal(direkitif(policy, 'frame-ancestors'), "frame-ancestors 'none'");
  assert.equal(direkitif(policy, 'base-uri'), "base-uri 'self'");
  assert.equal(direkitif(policy, 'form-action'), "form-action 'self'");
  assert.doesNotMatch(policy, /unsafe-eval/, 'produksi tidak boleh mengizinkan eval');
  assert.doesNotMatch(direkitif(policy, 'script-src'), /unsafe-inline/);
  /* Google Fonts masih dimuat dari index.html: izinkan hanya domain yang perlu. */
  assert.match(direkitif(policy, 'style-src'), /https:\/\/fonts\.googleapis\.com/);
  assert.match(direkitif(policy, 'font-src'), /https:\/\/fonts\.gstatic\.com/);
});

test('CSP dev hanya melonggarkan skrip/websocket untuk HMR, direkitif inti tetap', () => {
  const dev = buildCsp('development');
  assert.match(direkitif(dev, 'script-src'), /'unsafe-inline'/);
  assert.match(direkitif(dev, 'connect-src'), /ws:/);
  assert.equal(direkitif(dev, 'frame-ancestors'), "frame-ancestors 'none'");
  assert.equal(direkitif(dev, 'object-src'), "object-src 'none'");
});

test('vercel.json mengirim CSP yang sama persis dengan kebijakan produksi', () => {
  const vercel = JSON.parse(baca('vercel.json')) as {
    headers: Array<{ headers: Array<{ key: string; value: string }> }>;
  };
  const semua = vercel.headers.flatMap((entry) => entry.headers);
  const header = semua.find((entry) => entry.key === CSP_HEADER);
  assert.ok(header, 'vercel.json harus mengirim Content-Security-Policy');
  assert.equal(header.value, buildCsp('production'));
});

test('aplikasi Express memasang CSP dari sumber yang sama', () => {
  const app = baca('server/app.ts');
  assert.match(app, /import \{ CSP_HEADER, buildCsp \} from '\.\/lib\/csp'/);
  assert.match(app, /res\.setHeader\(\s*CSP_HEADER,\s*buildCsp\(/);
  assert.match(app, /NODE_ENV === 'production' \? 'production' : 'development'/);
});

test('tidak ada skrip inline di index.html; inisialisasi tema ada di berkas terpisah', () => {
  const html = baca('index.html');
  assert.doesNotMatch(
    html,
    /<script(?![^>]*\bsrc=)[^>]*>/i,
    'skrip inline harus dipindah ke berkas agar script-src tetap tanpa unsafe-inline',
  );
  assert.match(html, /<script src="\/theme-init\.js"><\/script>/);
  assert.ok(existsSync(join(root, 'public', 'theme-init.js')));
  const tema = baca('public/theme-init.js');
  assert.match(tema, /intorma-theme/);
  assert.match(tema, /intorma-comfort/);
});
