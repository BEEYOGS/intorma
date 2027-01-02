/**
 * Penjaga migrasi penuh token Studio Console (obsidian-geist-nyx v2) di seluruh
 * berkas `.tsx` dalam `src/` dan `app/`.
 *
 * Pengecualian eksplisit:
 * - `src/pages/customer/NotaPage.tsx` & `app/nota/[kode]/page.tsx`: gaya cetak A4 kertas putih.
 * - `src/components/ui/magic/animated-gradient-text.tsx`: gradien CSS eksplisit.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const EXCLUDED = new Set([
  'src/pages/customer/NotaPage.tsx',
  'app/nota/[kode]/page.tsx',
  'src/components/ui/magic/animated-gradient-text.tsx',
]);

const LEGACY_TOKEN_RE =
  /var\(--(?:bg|bg-subtle|surface|surface-elevated|surface-hover|surface-hover-strong|border|border-strong|text-primary|text-secondary|text-muted|accent|accent-soft|accent-on-soft|accent-hover|on-accent|on-status|success|warning|danger|info|success-fg|warning-fg|danger-fg|info-fg|gradient-[a-z-]+)\)/;

function walkTsx(dirRel: string, out: string[] = []): string[] {
  const dir = path.join(root, dirRel);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = `${dirRel}/${entry.name}`;
    if (entry.isDirectory()) walkTsx(rel, out);
    else if (entry.isFile() && entry.name.endsWith('.tsx')) out.push(rel);
  }
  return out;
}

test('seluruh berkas TSX src/ dan app/ memakai token --v2-* tanpa alias CSS v1', () => {
  const files = [...walkTsx('src'), ...walkTsx('app')].filter((rel) => !EXCLUDED.has(rel));
  assert.ok(files.length >= 180, `diharapkan >= 180 berkas tsx, ditemukan ${files.length}`);

  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (LEGACY_TOKEN_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `token CSS v1 ditemukan di src/ atau app/:\n${hits.join('\n')}`);
});

test('tidak ada pasangan kontras rendah --v2-bg-accent + --v2-text-inverse di src/ maupun app/', () => {
  const files = [...walkTsx('src'), ...walkTsx('app')].filter((rel) => !EXCLUDED.has(rel));
  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (line.includes('bg-[var(--v2-bg-accent)]') && line.includes('text-[var(--v2-text-inverse)]')) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `pasangan kontras rendah ditemukan:\n${hits.join('\n')}`);
});

test('tidak ada teks --v2-text-inverse pada permukaan gelap --v2-bg-base/deep/layer/subtle', () => {
  const files = [...walkTsx('src'), ...walkTsx('app')].filter((rel) => !EXCLUDED.has(rel));
  const darkBgRe = /bg-\[var\(--v2-bg-(?:base|deep|layer-\d+|subtle)\)\]/;
  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (darkBgRe.test(line) && line.includes('text-[var(--v2-text-inverse)]')) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `teks gelap di permukaan gelap ditemukan:\n${hits.join('\n')}`);
});

test('helper runtime src/lib/*.ts bebas alias token CSS v1', () => {
  const dir = path.join(root, 'src/lib');
  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') && entry.name !== 'theme-color.ts')
    .map((entry) => `src/lib/${entry.name}`);
  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      const trimmed = line.trim();
      if (trimmed.startsWith('*') || trimmed.startsWith('//')) continue;
      if (LEGACY_TOKEN_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${trimmed.slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `token CSS v1 ditemukan di src/lib/*.ts:\n${hits.join('\n')}`);
});
