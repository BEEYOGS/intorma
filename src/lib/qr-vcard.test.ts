import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVCard } from './qr-vcard.ts';

test('buildVCard membentuk payload vCard 3.0 valid dan meng-escape karakter khusus', () => {
  const vcard = buildVCard({
    fullName: 'Yogi; Studio',
    org: 'in.torma, Singkawang',
    phone: '+6289617607952',
    email: 'halo@intorma.id',
  });
  assert.match(vcard, /^BEGIN:VCARD\nVERSION:3\.0\n/);
  assert.match(vcard, /FN:Yogi\\; Studio/);
  assert.match(vcard, /ORG:in\.torma\\, Singkawang/);
  assert.match(vcard, /END:VCARD$/);
});
