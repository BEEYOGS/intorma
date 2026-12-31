/**
 * Uji unit & integrasi adapter Resend, Vision OCR draft roster, dan Cloudflare R2 SigV4.
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-int-ext-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'int-ext-test-password';
process.env.ADMIN_SECRET = 'int-ext-test-secret-0123456789abcdef';
delete process.env.RESEND_API_KEY;
delete process.env.RESEND_FROM_EMAIL;
delete process.env.GOOGLE_VISION_API_KEY;
delete process.env.R2_ACCOUNT_ID;
delete process.env.R2_ACCESS_KEY_ID;
delete process.env.R2_SECRET_ACCESS_KEY;
delete process.env.R2_BUCKET;

const { escapeEmailHtml, buildBasicStudioEmailHtml } = await import('../gateways/resend');
const { parseRosterLinesFromText } = await import('../gateways/vision-ocr');
const { createR2PresignedUrl, sanitizeR2ObjectKey } = await import('../gateways/r2');
const { buildMetaTemplatePayload, sanitizeMetaTemplateParam } = await import(
  '../gateways/meta-wa-templates'
);
const { parseSentryDsn, redactSentryText } = await import('../lib/sentry');
const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('resend html escaping dan sanitasi R2 path traversal bekerja ketat', () => {
  assert.equal(escapeEmailHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const html = buildBasicStudioEmailHtml('Halo <b>', 'Cek <img src=x onerror=alert(1)>');
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img'));

  assert.equal(sanitizeR2ObjectKey('../secret.txt'), null);
  assert.equal(sanitizeR2ObjectKey('orders/INT-01/final.pdf'), 'orders/INT-01/final.pdf');
  assert.equal(sanitizeR2ObjectKey('/orders/INT-01/../../etc/passwd'), null);
});

test('cloudflare R2 presigned URL SigV4 deterministik saat env lengkap (uji memori)', () => {
  process.env.R2_ACCOUNT_ID = 'acct123';
  process.env.R2_ACCESS_KEY_ID = 'key123';
  process.env.R2_SECRET_ACCESS_KEY = 'secret123';
  process.env.R2_BUCKET = 'intorma-master';
  const out = createR2PresignedUrl({
    method: 'PUT',
    objectKey: 'orders/INT-01/master.pdf',
    expiresInSec: 600,
    now: new Date('2026-12-31T00:00:00.000Z'),
  });
  assert.equal(out.ok, true);
  assert.match(out.url ?? '', /^https:\/\/acct123\.r2\.cloudflarestorage\.com\/intorma-master\/orders\/INT-01\/master\.pdf\?/);
  assert.match(out.url ?? '', /X-Amz-Algorithm=AWS4-HMAC-SHA256/);
  assert.match(out.url ?? '', /X-Amz-Signature=[0-9a-f]{64}$/);
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCESS_KEY_ID;
  delete process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_BUCKET;
});

test('parser draft roster mengekstrak nama/nomor/ukuran dan menandai baris ambigu', () => {
  const entries = parseRosterLinesFromText(
    'DAFTAR NAMA JERSEY\n1. BUDI SANTOSO #10 L\nAndi 7 XL\nRaka - 99 - XXXL\nBima tanpa nomor',
  );
  assert.equal(entries.length, 4);
  assert.deepEqual(
    { name: entries[0].name, number: entries[0].number, size: entries[0].size, needsReview: entries[0].needsReview },
    { name: 'BUDI SANTOSO', number: '10', size: 'L', needsReview: false },
  );
  assert.equal(entries[2].size, '3XL');
  assert.equal(entries[3].needsReview, true);
});

test('endpoint /api/integrations/* menegakkan auth, reviewRequired, dan jujur 503 tanpa key', async () => {
  const anon = await fetch(`${baseUrl}/api/integrations/ocr/parse-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: '1. Budi 10 L' }),
  });
  assert.equal(anon.status, 401);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'int-ext-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const parseRes = await fetch(`${baseUrl}/api/integrations/ocr/parse-text`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: '1. Budi #10 L\nSari M' }),
  });
  assert.equal(parseRes.status, 200);
  const parseJson = (await parseRes.json()) as {
    reviewRequired: boolean;
    total: number;
    needsReviewCount: number;
  };
  assert.equal(parseJson.reviewRequired, true);
  assert.equal(parseJson.total, 2);
  assert.equal(parseJson.needsReviewCount, 1);

  const emailRes = await fetch(`${baseUrl}/api/integrations/email/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ to: 'a@example.com', subject: 'Invoice', text: 'Halo' }),
  });
  assert.equal(emailRes.status, 503);

  const ocrRes = await fetch(`${baseUrl}/api/integrations/ocr/roster`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageBase64: 'AAAA' }),
  });
  assert.equal(ocrRes.status, 503);
  const ocrJson = (await ocrRes.json()) as { reviewRequired: boolean; unconfigured: boolean };
  assert.equal(ocrJson.reviewRequired, true);
  assert.equal(ocrJson.unconfigured, true);

  const r2Res = await fetch(`${baseUrl}/api/integrations/r2/presign`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ method: 'PUT', objectKey: 'orders/INT-01/master.pdf' }),
  });
  assert.equal(r2Res.status, 503);

  delete process.env.SENTRY_DSN;
  const sentryRes = await fetch(`${baseUrl}/api/integrations/sentry/test`, {
    method: 'POST',
    headers,
  });
  assert.equal(sentryRes.status, 503);

  const tplRes = await fetch(`${baseUrl}/api/integrations/wa/template-preview`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      template: 'shipping_waybill',
      to: '081234567890',
      params: {
        customerName: 'Raka\nPratama',
        orderCode: 'INT-01',
        courier: 'JNE',
        waybill: 'JNE12345',
      },
    }),
  });
  assert.equal(tplRes.status, 200);
  const tplJson = (await tplRes.json()) as { ok: boolean; previewText: string };
  assert.equal(tplJson.ok, true);
  assert.match(tplJson.previewText, /Raka Pratama.*JNE12345/);
});

test('sentry DSN parser/redaksi dan builder template Meta WA aman & ketat', () => {
  const parsed = parseSentryDsn('https://abc123@o456.ingest.sentry.io/78901');
  assert.ok(parsed);
  assert.equal(parsed.envelopeUrl, 'https://o456.ingest.sentry.io/api/78901/envelope/');
  assert.equal(parseSentryDsn('not-a-dsn'), null);
  assert.equal(
    redactSentryText('err Bearer secret_token_123 password=rahasia'),
    'err Bearer [REDACTED] password=[REDACTED]',
  );

  assert.equal(sanitizeMetaTemplateParam('Halo\n\n  dunia\tbaru'), 'Halo dunia baru');
  const built = buildMetaTemplatePayload({
    to: '081299990000',
    template: 'order_ready_pickup',
    params: { customerName: 'Dewi', orderCode: 'INT-99' },
  });
  assert.equal(built.ok, true);
  const bad = buildMetaTemplatePayload({
    to: 'abc',
    template: 'order_ready_pickup',
    params: { customerName: 'Dewi', orderCode: 'INT-99' },
  });
  assert.equal(bad.ok, false);
});
