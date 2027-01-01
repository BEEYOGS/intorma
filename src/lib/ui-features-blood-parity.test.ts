import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_BUNDLES,
  calculateBundleQuote,
  resolveBundleThemeCode,
  resolveBundleThemeKey,
} from './bundling-engine';
import {
  buildPreviewQrisPayload,
  crc16Ccitt,
  resolveQrisCheckoutMode,
  resolveQrisUrgencyLevel,
} from './qris';
import {
  bloodBcaAccountValid,
  bloodBundleDiscountAmt,
  bloodBundleFinalTotal,
  bloodBundleThemeCode,
  bloodQrisCheckoutMode,
  bloodQrisUrgencyLevel,
} from '../../server/lib/blood-wasm';

test('CRC16-CCITT EMVCo standard vector and preview QRIS payload checksum', () => {
  assert.equal(crc16Ccitt('123456789'), 0x29b1);
  const payload = buildPreviewQrisPayload({
    merchantName: 'YOGI',
    city: 'SINGKAWANG',
    amount: 30000,
    reference: 'INT-301226001',
  });
  assert.ok(payload.startsWith('000201010212'));
  assert.ok(payload.includes('540530000'));
  assert.ok(payload.includes('6304'));
  const body = payload.slice(0, -4);
  const givenCrc = payload.slice(-4);
  const expectedCrc = crc16Ccitt(body).toString(16).toUpperCase().padStart(4, '0');
  assert.equal(givenCrc, expectedCrc);
});

test('Blood WASM parity: bundle pricing and distinct theme codes', async () => {
  for (const [idx, pkg] of STUDIO_BUNDLES.entries()) {
    const quote = calculateBundleQuote(pkg);
    const featured = pkg.id === 'event-kit';
    const wasmDisc = await bloodBundleDiscountAmt(quote.normalTotal, pkg.discountPercent);
    const wasmTotal = await bloodBundleFinalTotal(quote.normalTotal, pkg.discountPercent);
    const wasmTheme = await bloodBundleThemeCode(idx, featured);

    assert.equal(wasmDisc.engine, 'blood-wasm');
    assert.equal(wasmTotal.engine, 'blood-wasm');
    assert.equal(wasmTheme.engine, 'blood-wasm');
    assert.equal(wasmDisc.amount, quote.discountAmount);
    assert.equal(wasmTotal.total, quote.bundleTotal);
    assert.equal(wasmTheme.code, resolveBundleThemeCode(idx, featured));
  }

  assert.equal(resolveBundleThemeKey(0, false), 'emerald-teal');
  assert.equal(resolveBundleThemeKey(1, true), 'royal-blue');
  assert.equal(resolveBundleThemeKey(2, false), 'royal-violet');
});

test('Blood WASM parity: BCA 10-digit account validation', async () => {
  assert.deepEqual(await bloodBcaAccountValid(10), { valid: true, engine: 'blood-wasm' });
  assert.deepEqual(await bloodBcaAccountValid(9), { valid: false, engine: 'blood-wasm' });
  assert.deepEqual(await bloodBcaAccountValid(12), { valid: false, engine: 'blood-wasm' });
});

test('Blood WASM parity: QRIS-only checkout mode priority and urgency', async () => {
  const modeCases: Array<[boolean, boolean, boolean]> = [
    [true, true, true],
    [true, false, true],
    [false, true, true],
    [false, false, true],
    [false, false, false],
  ];
  for (const [hasQr, hasVa, hasRedirect] of modeCases) {
    const wasm = await bloodQrisCheckoutMode(hasQr, hasVa, hasRedirect);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.mode, resolveQrisCheckoutMode(hasQr, hasVa, hasRedirect));
  }

  for (const sec of [-5, 0, 120, 299, 300, 3600]) {
    const wasm = await bloodQrisUrgencyLevel(sec);
    assert.equal(wasm.engine, 'blood-wasm');
    assert.equal(wasm.level, resolveQrisUrgencyLevel(sec));
  }
});
