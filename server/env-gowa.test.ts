import test from 'node:test';
import assert from 'node:assert/strict';
import { getEnv } from './env.ts';

test('getEnv mengenali provider GoWA saat GOWA_BASE_URL, USER, PASS diset', () => {
  const prev = {
    WA_PROVIDER: process.env.WA_PROVIDER,
    GOWA_BASE_URL: process.env.GOWA_BASE_URL,
    GOWA_USERNAME: process.env.GOWA_USERNAME,
    GOWA_PASSWORD: process.env.GOWA_PASSWORD,
    GOWA_DEVICE_ID: process.env.GOWA_DEVICE_ID,
  };
  try {
    process.env.WA_PROVIDER = 'gowa';
    process.env.GOWA_BASE_URL = 'https://gowa.example.com/';
    process.env.GOWA_USERNAME = 'admin';
    process.env.GOWA_PASSWORD = 'secret';
    process.env.GOWA_DEVICE_ID = '6289617607952';
    const env = getEnv();
    assert.equal(env.waProvider, 'gowa');
    assert.equal(env.waConfigured, true);
    assert.equal(env.gowaBaseUrl, 'https://gowa.example.com');
    assert.equal(env.gowaDeviceId, '6289617607952');
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
