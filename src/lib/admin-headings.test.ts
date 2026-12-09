import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const adminPages = fileURLToPath(new URL('../pages/admin/', import.meta.url));
const shell = readFileSync(new URL('../components/layout/AdminShell.tsx', import.meta.url), 'utf8');

function headingCount(source: string, level: 1 | 2): number {
  return [...source.matchAll(new RegExp(`<h${level}(?:\\s|>)`, 'g'))].length;
}

test('admin shell owns the single page-level heading for authenticated admin routes', () => {
  assert.equal(headingCount(shell, 1), 1);
  assert.match(shell, /<h1[^>]*>\{title\}<\/h1>/);

  const pages = readdirSync(adminPages, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx') && entry.name !== 'AdminLoginPage.tsx')
    .map((entry) => ({
      name: entry.name,
      source: readFileSync(join(adminPages, entry.name), 'utf8'),
    }));

  assert.ok(pages.length > 0, 'admin route pages should be discovered');
  for (const page of pages) {
    assert.equal(headingCount(page.source, 1), 0, `${page.name} must not duplicate the shell h1`);
  }
});
