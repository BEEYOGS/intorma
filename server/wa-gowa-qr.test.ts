import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('endpoint admin Drive check & GoWA QR tersedia dan terlindungi otorisasi', () => {
  const driveRoute = path.join(root, 'app/api/admin/drive/check/route.ts');
  const gowaRoute = path.join(root, 'app/api/admin/wa/gowa/qr/route.ts');
  assert.equal(existsSync(driveRoute), true);
  assert.equal(existsSync(gowaRoute), true);

  for (const file of [driveRoute, gowaRoute]) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /authorizeNextAdmin\(req,\s*\['dashboard:all'\]\)/);
  }
});

test('route integrations memakai env.midtrans.enabled dan env.midtrans.environment', () => {
  const src = readFileSync(path.join(root, 'app/api/admin/integrations/route.ts'), 'utf8');
  assert.match(src, /env\.midtrans\.enabled/);
  assert.match(src, /env\.midtrans\.environment/);
  assert.doesNotMatch(src, /env\.midtransEnabled/);
  assert.doesNotMatch(src, /env\.midtransIsProduction/);
});
