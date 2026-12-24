import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDriveFolderName, normalizeDesignerCode } from './spk-folder';

test('buildDriveFolderName membentuk {customer_name} {designer_code} secara konsisten', () => {
  assert.equal(buildDriveFolderName('Budi Santoso', 'd01'), 'Budi Santoso D01');
  assert.equal(buildDriveFolderName('Toko: Maju/Jaya*?', 'dn-2'), 'Toko Maju Jaya DN-2');
  assert.equal(buildDriveFolderName('Sari', ''), 'Sari');
  assert.equal(buildDriveFolderName('  ', '  a1 '), 'TANPA NAMA A1');
  assert.equal(normalizeDesignerCode('yg 01!'), 'YG01');
});
