import test from 'node:test';
import assert from 'node:assert/strict';
import { detectInstallPlatform, getPlatformInstallGuide } from './pwa';

test('detectInstallPlatform identifies Android, iOS, iPadOS, and Desktop properly', () => {
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'),
    'android',
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'),
    'ios',
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 5),
    'ios',
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36', 0),
    'desktop',
  );
});

test('getPlatformInstallGuide returns non-empty instructions for each platform', () => {
  for (const platform of ['android', 'ios', 'desktop'] as const) {
    const guide = getPlatformInstallGuide(platform);
    assert.equal(guide.platform, platform);
    assert.ok(guide.title.length > 5);
    assert.ok(guide.browserNote.length > 5);
    assert.ok(guide.steps.length >= 3);
  }
});

test('service worker tidak mem-precache chunk admin berat', async () => {
  const { readFile } = await import('node:fs/promises');
  const config = await readFile('vite.config.ts', 'utf8');
  assert.match(config, /globIgnores/);
  assert.match(config, /AdminStickerToolPage-\*\.js/);
  assert.match(config, /Mockup3D-\*\.js/);
  assert.match(config, /xlsx-\*\.js/);
});
