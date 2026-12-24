import test from 'node:test';
import assert from 'node:assert/strict';
import { isChunkLoadError, shouldAutoReloadForChunk } from './chunk-error';

test('isChunkLoadError mengenali pesan error chunk dinamis Vite/Webpack', () => {
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/AdminChatPage-abc.js')),
    true,
  );
  assert.equal(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 42 failed.')), true);
  assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/x.css')), true);
  assert.equal(isChunkLoadError(new Error('Cannot read properties of undefined')), false);
  assert.equal(isChunkLoadError(null), false);
});

test('shouldAutoReloadForChunk mencegah loop reload dalam cooldown', () => {
  const now = 1_000_000;
  assert.equal(shouldAutoReloadForChunk(null, now), true);
  assert.equal(shouldAutoReloadForChunk(now - 5_000, now, 30_000), false);
  assert.equal(shouldAutoReloadForChunk(now - 31_000, now, 30_000), true);
});
