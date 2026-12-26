import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dir = path.join(root, 'public', 'assets', 'designer-png');

test('aset PNG transparan Studio Desainer tersedia lengkap dan valid (magic bytes PNG)', () => {
  const manifestPath = path.join(dir, 'manifest.json');
  assert.equal(existsSync(manifestPath), true, 'manifest.json harus ada');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Array<{ file: string; width: number; height: number }>;
  assert.ok(manifest.length >= 8, `minimal 8 aset PNG, ditemukan ${manifest.length}`);

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const item of manifest) {
    const full = path.join(dir, item.file);
    assert.equal(existsSync(full), true, `aset hilang: ${item.file}`);
    const head = readFileSync(full).subarray(0, 8);
    assert.deepEqual(head, pngSig, `bukan PNG valid: ${item.file}`);
    assert.ok(item.width >= 300 && item.height >= 200);
  }
});
