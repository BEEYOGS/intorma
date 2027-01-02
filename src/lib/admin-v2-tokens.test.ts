/**
 * Penjaga migrasi token Studio Console (obsidian-geist-nyx v2) untuk seluruh
 * halaman admin dan komponen layout.
 *
 * Mencegah kembalinya token CSS v1 (--bg, --surface, --border, --text-primary,
 * --text-muted, --accent, --success, --warning, --danger, --gradient-*, dll.)
 * setelah sesi migrasi 25 gelombang.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const DIRS = ['src/pages/admin', 'src/components/layout'];

const LEGACY_TOKEN_RE =
  /var\(--(?:bg|bg-subtle|surface|surface-elevated|surface-hover|surface-hover-strong|border|border-strong|text-primary|text-secondary|text-muted|accent|accent-soft|accent-on-soft|accent-hover|on-accent|on-status|success|warning|danger|info|success-fg|warning-fg|danger-fg|info-fg|gradient-[a-z-]+)\)/;

function listTsx(dirRel: string): string[] {
  const dir = path.join(root, dirRel);
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
    .map((entry) => `${dirRel}/${entry.name}`);
}

test('seluruh halaman admin dan komponen layout memakai token --v2-* tanpa alias CSS v1', () => {
  const files = DIRS.flatMap(listTsx);
  assert.ok(files.length >= 30, `diharapkan >= 30 berkas tsx, ditemukan ${files.length}`);

  const hits: string[] = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (LEGACY_TOKEN_RE.test(line)) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `token CSS v1 ditemukan di admin/layout:\n${hits.join('\n')}`);
});

test('tidak ada pasangan kontras rendah --v2-bg-accent dengan --v2-text-inverse di admin/layout', () => {
  const hits: string[] = [];
  for (const rel of DIRS.flatMap(listTsx)) {
    const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
    for (const [idx, line] of lines.entries()) {
      if (line.includes('bg-[var(--v2-bg-accent)]') && line.includes('text-[var(--v2-text-inverse)]')) {
        hits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(hits, [], `pasangan kontras rendah ditemukan:\n${hits.join('\n')}`);
});
