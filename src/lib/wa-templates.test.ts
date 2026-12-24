import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWaDirectLink, renderWaTemplate } from './wa-templates';

test('renderWaTemplate selalu menyertakan brand in.torma dan field utama', () => {
  const msg = renderWaTemplate('design_acc', {
    code: 'INT-011226001',
    customerName: 'Budi',
    serviceName: 'Spanduk Flexi',
    accUrl: 'https://in-torma.vercel.app/acc/abc',
  });
  assert.ok(msg.includes('*in.torma*'));
  assert.ok(msg.includes('INT-011226001'));
  assert.ok(msg.includes('https://in-torma.vercel.app/acc/abc'));
});

test('buildWaDirectLink menormalisasi nomor Indonesia dan meng-encode pesan', () => {
  const url = buildWaDirectLink('0812-3456-7890', 'Halo in.torma!');
  assert.equal(url, 'https://wa.me/6281234567890?text=Halo%20in.torma!');
  assert.equal(buildWaDirectLink('', 'Halo'), '');
});
