/**
 * Push yang ditahan jam tenang harus dikirim ulang, bukan hilang.
 *
 * Sebelum ada antrean ini, `notifyAdmins` mengembalikan `{quiet:true}` dan
 * notifikasinya lenyap: penerima tidak pernah tahu ada pesanan baru karena
 * tidak ada mekanisme apa pun yang mengirimnya setelah jam tenang berakhir.
 *
 * Uji ini memakai jalur nyata (`notifyAdmins` menulis, `drainQuietQueue` membaca)
 * agar sambungan antar modul ikut terbukti, bukan hanya masing-masing fungsi.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intorma-quiet-queue-'));
process.env.INTORMA_DATA_DIR = tmp;
process.env.DATABASE_URL = '';
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;

const { storeRepo } = await import('./store');
const { notifyAdmins, notifyCustomer } = await import('./gateways/notifications');
const { drainQuietQueue } = await import('./gateways/quiet-queue');

const ENDPOINT = 'https://example.invalid/push/quiet-queue-test';

async function seedDevice(role: 'admin' | 'customer', customerWa?: string) {
  await storeRepo.savePushSubscription({
    endpoint: role === 'admin' ? ENDPOINT : `${ENDPOINT}/${customerWa}`,
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
    role,
    customerWa: customerWa ?? null,
    userAgent: 'test-runner',
  });
}

async function setPrefs(
  type: 'admin' | 'customer',
  ref: string,
  patch: Record<string, unknown>,
) {
  const current = await storeRepo.getNotificationPreferences(type, ref);
  // Urutan penting: `current` dulu, lalu `patch` menimpanya. Kalau dibalik,
  // perubahan di dalam tes diam-diam terabaikan dan tes menguji keadaan salah.
  const next = { ...current };
  next.push_enabled = true;
  Object.assign(next, patch);
  await storeRepo.saveNotificationPreferences(type, ref, next);
}

const everywhere = { quiet_start: '00:00', quiet_end: '23:59' };

const payload = {
  title: 'Pesanan baru',
  body: 'INV-QUEUE menunggu konfirmasi',
  url: '/admin/pesanan',
  tag: 'order-new',
  data: { kind: 'order' },
};

/** Rentang yang pasti tidak mencakup "sekarang" di Asia/Jakarta. */
function neverNow() {
  const now = new Date();
  const jakartaMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 7 * 60) % (24 * 60);
  const startMinutes = (jakartaMinutes + 60) % (24 * 60);
  const endMinutes = (jakartaMinutes + 120) % (24 * 60);
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { quiet_start: fmt(startMinutes), quiet_end: fmt(endMinutes) };
}

test('push yang ditahan jam tenang TERCATAT di antrean', async () => {
  await seedDevice('admin');
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...everywhere });

  const result = await notifyAdmins(payload);
  assert.equal(result.quiet, true);
  assert.equal(result.queued, true, 'harus ditandai masuk antrean');

  const queued = await storeRepo.listDueQuietPush(new Date(Date.now() + 2 * 86_400_000));
  const mine = queued.find((q) => q.tag === 'order-new' && q.recipient_type === 'admin');
  assert.ok(mine, 'entri antrean harus ada');
  assert.equal(mine.body, payload.body);
  assert.equal(mine.url, '/admin/pesanan');
});

test('antrean TIDAK dikirim sebelum jam tenang berakhir', async () => {
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...everywhere });
  const before = await drainQuietQueue(new Date()); // sekarang: masih jam tenang
  assert.equal(before.due, 0, 'tidak ada yang jatuh tempo saat masih jam tenang');
});

test('setelah jam tenang berakhir antrean dikirim dan dibersihkan', async () => {
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...everywhere });
  await notifyAdmins({ ...payload, tag: 'order-drain', body: 'Terkirim setelah jam tenang' });

  // Jam tenang bergeser ke rentang yang tidak mencakup "sekarang": persis
  // keadaan setelah jam tenang berakhir, tanpa bergantung jam dinding.
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...neverNow() });

  const later = new Date(Date.now() + 2 * 86_400_000);
  const drained = await drainQuietQueue(later);
  assert.ok(drained.due >= 1, 'entri harus jatuh tempo');
  assert.ok(drained.failed >= 1, 'endpoint palsu harus dicoba dan gagal');
  assert.equal(drained.rescheduled, 0, 'tidak boleh dijadwalkan ulang di luar jam tenang');
  assert.equal(drained.sent, 0, 'tidak ada yang benar-benar terkirim');

  // Endpoint mati → percobaan berikutnya dijadwalkan sehari kemudian.
  const tomorrow = new Date(later.getTime() + 25 * 60 * 60 * 1000);
  const pending = await storeRepo.listDueQuietPush(tomorrow);
  const entry = pending.find((q) => q.tag === 'order-drain');
  assert.ok(entry, 'entri harus disimpan untuk dicoba lagi');
  assert.equal(entry.attempts, 1, 'percobaan gagal harus tercatat');
});

test('entri dibuang setelah batas percobaan habis, tidak menumpuk selamanya', async () => {
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...everywhere });
  await notifyAdmins({ ...payload, tag: 'order-dead' });
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...neverNow() });

  // Tiga kali percobaan gagal: due → dicoba (gagal) → dijadwalkan ulang.
  let clock = new Date(Date.now() + 2 * 86_400_000);
  for (let i = 0; i < 3; i += 1) {
    await drainQuietQueue(clock);
    clock = new Date(clock.getTime() + 2 * 86_400_000);
  }

  const far = new Date(Date.now() + 30 * 86_400_000);
  const left = await storeRepo.listDueQuietPush(far);
  assert.equal(
    left.filter((q) => q.tag === 'order-dead').length,
    0,
    'setelah batas percobaan entri harus dibuang',
  );
});

test('entri yang dijangkau ulang memakai jam selesai baru, bukan jadwal lama', async () => {
  await setPrefs('admin', 'studio', { quiet_hours_enabled: true, ...everywhere });
  await notifyAdmins({ ...payload, tag: 'order-defer' });

  const later = new Date(Date.now() + 2 * 86_400_000);
  const drained = await drainQuietQueue(later);
  assert.ok(drained.rescheduled >= 1, 'harus dijadwalkan ulang');

  // Cari jauh di masa depan supaya entri yang sengaja ditunda ikut terlihat.
  const after = await storeRepo.listDueQuietPush(new Date(Date.now() + 4 * 86_400_000));
  const entry = after.find((q) => q.tag === 'order-defer');
  assert.ok(entry, 'entri harus tetap ada untuk dicoba lagi');
  assert.ok(
    new Date(entry.next_attempt_at).getTime() > later.getTime(),
    'jadwal harus dimajukan ke jam selesai berikutnya',
  );
  assert.equal(entry.suppressed_count, 1, 'penjadwalan ulang tidak boleh menambah hitungan');
});

test('push yang dimatikan penerima membuang entri, bukan menumpuk', async () => {
  await seedDevice('customer', '6281200000011');
  await setPrefs('customer', '6281200000011', { quiet_hours_enabled: true, ...everywhere });
  await notifyCustomer('6281200000011', { ...payload, tag: 'order-off', url: '/lacak/X' });

  await setPrefs('customer', '6281200000011', {
    quiet_hours_enabled: false,
    push_enabled: false,
  });

  const drained = await drainQuietQueue(new Date(Date.now() + 2 * 86_400_000));
  assert.ok(drained.dropped >= 1, 'entri harus dibuang');
  const left = await storeRepo.listDueQuietPush(new Date(Date.now() + 2 * 86_400_000));
  assert.equal(left.filter((q) => q.tag === 'order-off').length, 0);
});

test('perubahan berulang untuk tag sama digabung, bukan menumpuk', async () => {
  await setPrefs('customer', '6281200000011', {
    quiet_hours_enabled: true,
    push_enabled: true,
    ...everywhere,
  });
  for (const status of ['diproses', 'dicetak', 'dikemas']) {
    await notifyCustomer('6281200000011', {
      ...payload,
      tag: 'order-merge',
      body: `Pesanan ${status}`,
    });
  }
  const queued = await storeRepo.listDueQuietPush(new Date(Date.now() + 2 * 86_400_000));
  const mine = queued.filter((q) => q.tag === 'order-merge');
  assert.equal(mine.length, 1, 'satu entri per (penerima, tag)');
  assert.equal(mine[0].suppressed_count, 3, 'hitungan tertahan harus terakumulasi');
  assert.equal(mine[0].body, 'Pesanan dikemas', 'teks terbaru yang menang');
});

test.after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});
