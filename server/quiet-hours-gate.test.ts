/**
 * Jam tenang harus benar-benar menahan push pada jalur notifikasi nyata.
 *
 * Uji manual lewat `/api/push/test` tidak membuktikan apa pun: endpoint itu
 * sengaja melewati jam tenang karena pengguna menekan tombolnya sendiri.
 * Yang harus diuji adalah `notifyAdmins` / `notifyCustomer`, jalur yang dipakai
 * pesanan, pesan, dan pembayaran.
 *
 * Data disimpan di direktori sementara supaya tidak menyentuh `.data/` lokal.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intorma-quiet-'));
process.env.INTORMA_DATA_DIR = tmp;
process.env.DATABASE_URL = '';
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;

const { storeRepo } = await import('./store');
const { notifyAdmins, notifyCustomer } = await import('./gateways/notifications');

const ENDPOINT = 'https://example.invalid/push/quiet-hours-test';

async function seedAdminDevice() {
  await storeRepo.savePushSubscription({
    endpoint: ENDPOINT,
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
    role: 'admin',
    customerWa: null,
    userAgent: 'test-runner',
  });
}

/** Rentang yang pasti mencakup "sekarang" di zona Asia/Jakarta. */
function everywhereNow() {
  return { quiet_start: '00:00', quiet_end: '23:59' };
}

/** Rentang yang pasti tidak mencakup "sekarang". */
function neverNow() {
  const now = new Date();
  const jakartaMinutes =
    (now.getUTCHours() * 60 + now.getUTCMinutes() + 7 * 60) % (24 * 60);
  const startMinutes = (jakartaMinutes + 60) % (24 * 60);
  const endMinutes = (jakartaMinutes + 120) % (24 * 60);
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { quiet_start: fmt(startMinutes), quiet_end: fmt(endMinutes) };
}

async function setAdminPrefs(patch: Record<string, unknown>) {
  const current = await storeRepo.getNotificationPreferences('admin', 'studio');
  await storeRepo.saveNotificationPreferences('admin', 'studio', { ...current, ...patch });
}

const payload = {
  title: 'Pesanan baru',
  body: 'INV-TEST menunggu konfirmasi',
  url: '/admin/pesanan',
  tag: 'order-new',
  data: { kind: 'order' },
};

test('push DITAHAN saat penerima sedang jam tenang', async () => {
  await seedAdminDevice();
  await setAdminPrefs({ quiet_hours_enabled: true, ...everywhereNow() });

  const result = await notifyAdmins(payload);
  assert.equal(result.quiet, true, 'hasil harus menandai notifikasi ditahan');
  assert.equal(result.sent, 0);
  assert.equal(result.failed, 0, 'ditahan bukan gagal — tidak boleh dihitung error');
});

test('push DILEPAS saat jam tenang dimatikan', async () => {
  await seedAdminDevice();
  await setAdminPrefs({ quiet_hours_enabled: false, ...everywhereNow() });

  const result = await notifyAdmins(payload);
  assert.ok(!result.quiet, 'tidak boleh tertahan saat jam tenang mati');
  // Endpoint palsu: pengiriman pasti gagal, tetapi artinya ia BENAR-BENAR dicoba.
  assert.ok(
    result.sent > 0 || result.failed > 0,
    'push harus dicoba saat jam tenang mati',
  );
});

test('push DILEPAS saat sekarang di luar rentang jam tenang', async () => {
  await seedAdminDevice();
  await setAdminPrefs({ quiet_hours_enabled: true, ...neverNow() });

  const result = await notifyAdmins(payload);
  assert.ok(!result.quiet, 'di luar rentang harus lolos');
  assert.ok(result.sent > 0 || result.failed > 0);
});

test('pelanggan memakai preferensinya sendiri, terpisah dari admin', async () => {
  const wa = '6281200000011';
  await storeRepo.savePushSubscription({
    endpoint: `${ENDPOINT}/customer`,
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
    role: 'customer',
    customerWa: wa,
    userAgent: 'test-runner',
  });
  await storeRepo.saveNotificationPreferences('customer', wa, {
    in_app_enabled: true,
    push_enabled: true,
    quiet_hours_enabled: true,
    ...everywhereNow(),
    timezone: 'Asia/Jakarta',
  });

  const quiet = await notifyCustomer(wa, payload);
  assert.equal(quiet.quiet, true, 'preferensi pelanggan harus dipakai');

  await storeRepo.saveNotificationPreferences('customer', wa, {
    in_app_enabled: true,
    push_enabled: true,
    quiet_hours_enabled: false,
    quiet_start: '21:00',
    quiet_end: '07:00',
    timezone: 'Asia/Jakarta',
  });
  const loud = await notifyCustomer(wa, payload);
  assert.ok(!loud.quiet, 'setelah dimatikan harus lolos');
});

test.after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});
