import test from 'node:test';
import assert from 'node:assert/strict';
import { formatJobTicketText } from './job-ticket.ts';

test('formatJobTicketText menyusun SPK lengkap untuk operator cetak', () => {
  const txt = formatJobTicketText({
    code: 'INT-011226001',
    client: 'Kopi SKW',
    product: 'Spanduk Flexi',
    sizeLabel: '300×100 cm',
    qty: 2,
    finishing: 'Mata ayam 8',
    dpi: 120,
    deadlineLabel: 'Besok 17:00',
    paidStatus: 'DP',
  });
  assert.match(txt, /\[SPK IN\.TORMA\] INT-011226001/);
  assert.match(txt, /Kopi SKW/);
  assert.match(txt, /120 DPI/);
  assert.match(txt, /DP/);
});
