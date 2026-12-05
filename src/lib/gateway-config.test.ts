import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatStudioWhatsAppOrderCreated,
  formatStudioWhatsAppStatusUpdate,
  isWaConfigured,
  midtransConfiguration,
  matchesMidtransInvoice,
  orderCodeFromMidtransId,
  resolveSiteUrl,
  resolveWaProvider,
  trustedUploadOrigin,
} from './gateway-config';

test('resolveSiteUrl skips legacy/reserved aliases and normalizes trailing slashes', () => {
  assert.equal(resolveSiteUrl({}), 'https://in-torma.vercel.app');
  assert.equal(
    resolveSiteUrl({ nextPublicSiteUrl: 'https://intorma-psi.vercel.app/' }),
    'https://in-torma.vercel.app',
  );
  assert.equal(
    resolveSiteUrl({ nextPublicSiteUrl: 'https://in.torma.vercel.app/' }),
    'https://in-torma.vercel.app',
  );
  assert.equal(
    resolveSiteUrl({ nextPublicSiteUrl: 'https://in-torma.vercel.app/' }),
    'https://in-torma.vercel.app',
  );
  assert.equal(
    resolveSiteUrl({ vercelProductionUrl: 'custom.intorma.id' }),
    'https://custom.intorma.id',
  );
});

test('trustedUploadOrigin permits canonical origins and rejects unknown origins in production', () => {
  assert.equal(
    trustedUploadOrigin('https://in-torma.vercel.app', 'https://in-torma.vercel.app', true),
    'https://in-torma.vercel.app',
  );
  assert.equal(
    trustedUploadOrigin('https://evil.example.com', 'https://in-torma.vercel.app', true),
    'https://in-torma.vercel.app',
  );
  assert.equal(
    trustedUploadOrigin('http://localhost:3000', 'https://in-torma.vercel.app', true),
    'http://localhost:3000',
  );
});

test('resolveWaProvider and isWaConfigured resolve Fonnte, Cloud API, and OpenWA cleanly', () => {
  assert.equal(resolveWaProvider({ fonnteToken: 'abc' }), 'fonnte');
  assert.equal(resolveWaProvider({ metaToken: 't', metaPhoneId: '123' }), 'cloud');
  assert.equal(resolveWaProvider({ openwaBaseUrl: 'https://wa.local', openwaApiKey: 'k' }), 'openwa');
  assert.equal(resolveWaProvider({ waProvider: 'openwa', fonnteToken: 'abc' }), 'openwa');
  assert.equal(
    resolveWaProvider({ openwaBaseUrl: 'https://wa.local', openwaApiKey: 'k', fonnteToken: 'abc' }),
    'openwa',
  );
  assert.equal(resolveWaProvider({ waProvider: 'fonnte', openwaBaseUrl: 'https://wa.local', openwaApiKey: 'k' }), 'fonnte');

  assert.equal(isWaConfigured({}), false);
  assert.equal(isWaConfigured({ fonnteToken: 'tok' }), true);
  assert.equal(isWaConfigured({ waProvider: 'cloud', metaToken: 't', metaPhoneId: '123' }), true);
  assert.equal(isWaConfigured({ waProvider: 'cloud', metaToken: 't' }), false);
});

test('midtransConfiguration detects sandbox, production, missing, and mismatch states', () => {
  assert.deepEqual(midtransConfiguration('', ''), {
    enabled: false,
    environment: 'sandbox',
    keyEnvironment: 'missing',
    mismatch: false,
  });

  assert.deepEqual(midtransConfiguration('SB-Mid-server-123', 'false'), {
    enabled: true,
    environment: 'sandbox',
    keyEnvironment: 'sandbox',
    mismatch: false,
  });

  assert.deepEqual(midtransConfiguration('Mid-server-prod-123', 'true'), {
    enabled: true,
    environment: 'production',
    keyEnvironment: 'production',
    mismatch: false,
  });

  assert.deepEqual(midtransConfiguration('Mid-server-prod-123', ''), {
    enabled: true,
    environment: 'production',
    keyEnvironment: 'production',
    mismatch: false,
  });

  assert.deepEqual(midtransConfiguration('SB-Mid-server-123', ''), {
    enabled: true,
    environment: 'sandbox',
    keyEnvironment: 'sandbox',
    mismatch: false,
  });

  assert.equal(midtransConfiguration('SB-Mid-server-123', 'true').mismatch, true);
  assert.equal(midtransConfiguration('Mid-server-prod-123', 'false').mismatch, true);
});

test('orderCodeFromMidtransId extracts studio order code from suffixed transaction ids', () => {
  assert.equal(orderCodeFromMidtransId('INT-011226001'), 'INT-011226001');
  assert.equal(orderCodeFromMidtransId('INT-011226001-P1730000-ABCD'), 'INT-011226001');
});

test('matchesMidtransInvoice requires exact invoice ID and matching provider, invoice, and order amounts', () => {
  const valid = {
    receivedOrderId: 'INT-011226001-PABC123',
    expectedOrderId: 'INT-011226001-PABC123',
    notificationAmount: '65000.00',
    transactionAmount: '65000.00',
    invoiceAmount: 65000,
    orderAmount: 65000,
  };
  assert.equal(matchesMidtransInvoice(valid), true);
  assert.equal(matchesMidtransInvoice({ ...valid, receivedOrderId: 'INT-011226002-PABC123' }), false);
  assert.equal(matchesMidtransInvoice({ ...valid, transactionAmount: '64000.00' }), false);
  assert.equal(matchesMidtransInvoice({ ...valid, orderAmount: 64000 }), false);
  assert.equal(matchesMidtransInvoice({ ...valid, notificationAmount: 'NaN' }), false);
});

test('WhatsApp message formatters include order code, pricing summary, and tracking link', () => {
  const created = formatStudioWhatsAppOrderCreated({
    code: 'INT-011226001',
    name: 'Nadia',
    service: 'Desain Logo Brand',
    total: 250000,
    deadlineAt: '2026-12-10T10:00:00.000Z',
    trackUrl: 'https://in-torma.vercel.app/lacak/INT-011226001',
  });
  assert.match(created, /INT-011226001/);
  assert.match(created, /Nadia/);
  assert.match(created, /https:\/\/in-torma\.vercel\.app\/lacak\/INT-011226001/);

  const updated = formatStudioWhatsAppStatusUpdate({
    code: 'INT-011226001',
    name: 'Nadia',
    status: 'selesai',
    price: 250000,
    paid: true,
    note: 'Siap diambil di studio',
    trackUrl: 'https://in-torma.vercel.app/lacak/INT-011226001',
  });
  assert.match(updated, /Selesai/);
  assert.match(updated, /Lunas/);
  assert.match(updated, /Siap diambil di studio/);
});
