import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { Store } from '../lib/store.mjs';

async function tempStore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'intorma-console-'));
  const store = new Store(dir, '');
  await store.init();
  return { dir, store };
}

test('store menyimpan sampel dan menegakkan throttle', async () => {
  const { dir, store } = await tempStore();
  store.addSample({ cpu: 12.5, mem: 44.2, disk: 33, rx: 100, tx: 50, services: 9, down: 0 });
  store.addSample({ cpu: 99, mem: 99, disk: 99, rx: 1, tx: 1, services: 0, down: 9 });
  assert.equal(store.history.length, 1);
  assert.equal(store.historyFor(1)[0].cpu, 12.5);
  await store.flush();
  const raw = await fs.readFile(path.join(dir, 'history.ndjson'), 'utf8');
  assert.equal(raw.trim().split('\n').length, 1);
  await fs.rm(dir, { recursive: true, force: true });
});

test('sesi dibuat, dibaca, dan dicabut', async () => {
  const { dir, store } = await tempStore();
  const { raw, session } = await store.createSession('127.0.0.1', 'node-test');
  assert.equal(session.ip, '127.0.0.1');
  assert.equal(store.getSession(raw)?.id, session.id);
  assert.equal(store.listSessions(raw).find((row) => row.current)?.ip, '127.0.0.1');
  assert.equal(store.revokeSession(raw), true);
  assert.equal(store.getSession(raw), null);
  await store.flush();
  await fs.rm(dir, { recursive: true, force: true });
});
