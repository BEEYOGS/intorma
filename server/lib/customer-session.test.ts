/**
 * Uji sesi pelanggan (F-3 / R-05).
 *
 * Yang dibuktikan: token tidak bisa dipalsukan, tidak bisa dipakai untuk
 * mengaku sebagai nomor lain, kedaluwarsa, dan header lama tidak bisa
 * menggantikan token yang tidak sah.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ADMIN_PASSWORD = 'customer-session-test';

const {
  issueCustomerSession,
  verifyCustomerSession,
  sessionMatchesWa,
  resolveCustomerCaller,
  CUSTOMER_SESSION_TTL_MS,
} = await import('./customer-session');

/** Request palsu: hanya `headers` yang dibaca modul sesi. */
function fakeReq(headers: Record<string, string>) {
  const lower = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    headers: { cookie: lower.get('cookie') ?? '' },
    get(name: string) {
      return lower.get(name.toLowerCase());
    },
  } as unknown as import('express').Request;
}

test('sesi sah diverifikasi dan cocok dengan nomornya', () => {
  const { token, expiresAt } = issueCustomerSession('081234567890');
  assert.ok(expiresAt > Date.now());
  const session = verifyCustomerSession(token);
  assert.equal(session.ok, true);
  assert.equal(sessionMatchesWa(session, '081234567890'), true);
  // Nomor dengan format berbeda tetap cocok (dinormalisasi).
  assert.equal(sessionMatchesWa(session, '+62 812-3456-7890'), true);
});

test('sesi TIDAK bisa dipakai mengaku sebagai nomor lain', () => {
  const { token } = issueCustomerSession('081234567890');
  const session = verifyCustomerSession(token);
  assert.equal(sessionMatchesWa(session, '081299999999'), false, 'nomor lain harus ditolak');
  assert.equal(sessionMatchesWa(session, ''), false);
});

test('token yang dipalsukan atau diubah ditolak', () => {
  const { token } = issueCustomerSession('081234567890');
  const [subject, exp, sig] = token.split('.');

  assert.equal(verifyCustomerSession('').ok, false);
  assert.equal(verifyCustomerSession('bukan.token.valid').ok, false);
  assert.equal(verifyCustomerSession(`${subject}.${exp}.${sig.slice(0, -1)}x`).ok, false, 'tanda tangan diubah');
  assert.equal(verifyCustomerSession(`${subject}.${exp}`).ok, false, 'tanpa tanda tangan');
  assert.equal(verifyCustomerSession(`subjeklain.${exp}.${sig}`).ok, false, 'subjek diganti');
  assert.equal(verifyCustomerSession(`${subject}.${Number(exp) + 999999}.${sig}`).ok, false, 'masa berlaku diperpanjang');
});

test('token kedaluwarsa ditolak', () => {
  const { token } = issueCustomerSession('081234567890');
  const later = Date.now() + CUSTOMER_SESSION_TTL_MS + 1000;
  assert.equal(verifyCustomerSession(token, later).ok, false);
});

test('token sah di header x-customer-session membuktikan identitas', () => {
  const { token } = issueCustomerSession('081234567890');
  const caller = resolveCustomerCaller(
    fakeReq({ 'x-customer-session': token, 'x-customer-wa': '081234567890' }),
  );
  assert.equal(caller.via, 'session');
  // resolveCustomerCaller mengembalikan nomor ternormalisasi (62...), bukan format masukan.
  assert.equal(caller.wa, '6281234567890');
});

test('token sah tidak bisa dipasangkan dengan nomor orang lain', () => {
  const { token } = issueCustomerSession('081234567890');
  const caller = resolveCustomerCaller(
    fakeReq({ 'x-customer-session': token, 'x-customer-wa': '081299999999' }),
  );
  assert.equal(caller.wa, '', 'nomor tidak cocok harus menghasilkan tanpa identitas');
  assert.equal(caller.via, 'none');
});

test('token tidak sah TIDAK jatuh ke header lama', () => {
  const caller = resolveCustomerCaller(
    fakeReq({ 'x-customer-session': 'palsu.token.xxx', 'x-customer-wa': '081234567890' }),
  );
  assert.equal(caller.wa, '', 'token rusak tidak boleh dibantu header tanpa bukti');
  assert.equal(caller.via, 'none');
});

test('kuki HttpOnly juga diterima', () => {
  const { token } = issueCustomerSession('081234567890');
  const caller = resolveCustomerCaller(
    fakeReq({ cookie: `lain=1; intorma_customer=${token}; lagi=2`, 'x-customer-wa': '081234567890' }),
  );
  assert.equal(caller.via, 'session');
});

test('kompatibilitas: tanpa token, header lama masih diterima selama migrasi', () => {
  const caller = resolveCustomerCaller(fakeReq({ 'x-customer-wa': '081234567890' }));
  assert.equal(caller.via, 'legacy');
  assert.equal(caller.wa, '6281234567890');
});

test('setelah migrasi selesai, header lama bisa dimatikan di satu tempat', () => {
  const caller = resolveCustomerCaller(fakeReq({ 'x-customer-wa': '081234567890' }), {
    allowLegacyHeader: false,
  });
  assert.equal(caller.wa, '');
  assert.equal(caller.via, 'none');
});
