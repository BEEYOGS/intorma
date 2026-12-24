import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGowaDockerComposeSnippet, validateGowaConfig } from './gowa-config.ts';

test('validateGowaConfig memvalidasi URL, auth, dan normalisasi nomor WA', () => {
  const bad = validateGowaConfig({ baseUrl: 'invalid' });
  assert.equal(bad.ok, false);
  assert.ok(bad.missing.includes('GOWA_BASE_URL'));
  assert.ok(bad.missing.includes('GOWA_USERNAME'));

  const ok = validateGowaConfig({
    baseUrl: 'https://gowa.studio.id/',
    username: 'admin',
    password: 'pw',
    deviceId: '0896-1760-7952',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.normalizedUrl, 'https://gowa.studio.id');
  assert.equal(ok.devicePhone, '6289617607952');
});

test('buildGowaDockerComposeSnippet menyertakan webhook dan nomor 6289617607952', () => {
  const yaml = buildGowaDockerComposeSnippet({
    webhookUrl: 'https://in-torma.vercel.app/api/wa/webhook',
  });
  assert.match(yaml, /go-whatsapp-web-multidevice/);
  assert.match(yaml, /6289617607952/);
  assert.match(yaml, /https:\/\/in-torma\.vercel\.app\/api\/wa\/webhook/);
});
