/**
 * Penjaga migrasi penuh token Studio Console (obsidian-geist-nyx v2) di seluruh
 * berkas `.tsx` dalam `src/`.
 *
 * Pengecualian eksplisit:
 * - `src/pages/customer/NotaPage.tsx`: gaya cetak A4 kertas putih.
 * - `src/components/ui/magic/animated-gradient-text.tsx`: gradien CSS eksplisit.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const EXCLUDED = new Set([
  'src/pages/customer/NotaPage.tsx',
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

test('seluruh berkas TSX src/ memakai token --v2-* tanpa alias CSS v1 (kecuali nota cetak & gradien)', () => {
  const files = walkTsx('src').filter((rel) => !EXCLUDED.has(rel));
  assert.ok(files.length >= 100, `diharapkan >= 100 berkas tsx, ditemukan ${files.length}`);

  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (LEGACY_TOKEN_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `token CSS v1 ditemukan di src/:\n${hits.join('\n')}`);
});
