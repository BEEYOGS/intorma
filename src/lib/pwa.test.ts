import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PWA_DISMISS_COOLDOWN_MS,
  clearPwaPromptDismissed,
  detectInstallPlatform,
  getPlatformInstallGuide,
  isPwaPromptDismissed,
  savePwaPromptDismissed,
} from './pwa';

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

test('status dismiss PWA tersimpan di localStorage dengan masa tenang dan tahan data rusak', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  } as Storage;
  const now = 1_700_000_000_000;

  assert.equal(isPwaPromptDismissed(storage, now), false);
  assert.equal(savePwaPromptDismissed(storage, now), true);
  assert.equal(isPwaPromptDismissed(storage, now + 1000), true);
  assert.equal(isPwaPromptDismissed(storage, now + PWA_DISMISS_COOLDOWN_MS + 1), false);

  map.set('intorma-pwa-install-dismissed', 'rusak-bukan-angka');
  assert.equal(isPwaPromptDismissed(storage, now), false);

  clearPwaPromptDismissed(storage);
  assert.equal(map.size, 0);

  const brokenStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  } as unknown as Storage;
  assert.equal(isPwaPromptDismissed(brokenStorage, now), false);
  assert.equal(savePwaPromptDismissed(brokenStorage, now), false);
});
