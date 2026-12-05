import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCpuLine, cpuPercent, parseNetDev, parseSystemctlShow, safeEqual, clamp, ageSeconds } from '../lib/util.mjs';

test('parseCpuLine membaca total dan idle', () => {
  assert.deepEqual(parseCpuLine('cpu  1 2 3 4 5 6 7 8'), { total: 36, idle: 9 });
  assert.deepEqual(parseCpuLine(''), { total: 0, idle: 0 });
});

test('cpuPercent menghitung selisih dengan aman', () => {
  assert.equal(cpuPercent({ total: 100, idle: 50 }, { total: 200, idle: 75 }), 75);
  assert.equal(cpuPercent(null, { total: 1, idle: 1 }), 0);
  assert.equal(cpuPercent({ total: 10, idle: 2 }, { total: 10, idle: 2 }), 0);
});

test('parseNetDev menjumlahkan antarmuka non-loopback', () => {
  const text = ['Inter-|   Receive                                                |  Transmit', ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed', '    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0', '  eth0: 1000 2 0 0 0 0 0 0 2000 3 0 0 0 0 0 0', ''].join('\n');
  assert.deepEqual(parseNetDev(text), { rx: 1000, tx: 2000 });
});

test('parseSystemctlShow memisahkan blok unit', () => {
  const text = ['Id=alpha.service', 'ActiveState=active', '', 'Id=beta.service', 'ActiveState=failed', ''].join('\n');
  assert.deepEqual(parseSystemctlShow(text), [{ Id: 'alpha.service', ActiveState: 'active' }, { Id: 'beta.service', ActiveState: 'failed' }]);
});

test('safeEqual, clamp, dan ageSeconds', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(clamp(12, 0, 10), 10);
  assert.equal(clamp(-2, 0, 10), 0);
  assert.equal(ageSeconds(Date.now() - 5000) >= 4, true);
  assert.equal(ageSeconds('bukan tanggal'), null);
});
