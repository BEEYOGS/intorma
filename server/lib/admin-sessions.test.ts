/**
 * Logout admin harus BENAR-BENAR mengakhiri sesi.
 *
 * Cacat yang dijaga (terbukti di server lokal sebelum perbaikan ini):
 *   login -> token dipakai /api/admin/integrations (200) -> POST logout ->
 *   token yang SAMA masih 200. `/api/admin/logout` dulu hanya membalas
 *   `{ok:true}` tanpa menyentuh apa pun, sementara token HMAC berlaku 7 hari.
 *
 * Yang diuji di sini adalah logika sesungguhnya (`verifyAdminHeader`), bukan
 * tiruan: token dibuat oleh `signAdminTokenWithJti()`, lalu diperiksa lewat
 * header Authorization seperti request nyata.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type express from 'express';

// ADMIN_SECRET wajib stabil untuk menandatangani dan memverifikasi.
process.env.ADMIN_SECRET = 'uji-lokal-rahasia-tetap-2024';
process.env.DATABASE_URL = '';

const { signAdminTokenWithJti, verifyAdminHeader, ADMIN_TOKEN_TTL_MS } = await import('./middleware');
const { revokeAdminSession, isTokenRevoked, resetRevokedCacheForTests } = await import('./admin-sessions');

function fakeRequest(token: string): express.Request {
  return { headers: { authorization: `Bearer ${token}` } } as unknown as express.Request;
}

test.beforeEach(() => {
  resetRevokedCacheForTests();
});

test('token baru diterima dan membawa jti', () => {
  const signed = signAdminTokenWithJti('admin');
  assert.match(signed.jti, /^[0-9a-f]{24}$/, 'jti harus 12 byte hex');

  const result = verifyAdminHeader(fakeRequest(signed.token));
  assert.equal(result.ok, true);
  assert.equal(result.actor, 'admin');
  assert.equal(result.jti, signed.jti, 'jti harus ikut terverifikasi dari token');
});

test('setelah logout, token yang SAMA ditolak', async () => {
  const signed = signAdminTokenWithJti('admin');
  assert.equal(verifyAdminHeader(fakeRequest(signed.token)).ok, true, 'sebelum logout harus sah');

  await revokeAdminSession(signed.jti);
  assert.equal(isTokenRevoked(signed.jti), true);

  const after = verifyAdminHeader(fakeRequest(signed.token));
  assert.equal(after.ok, false, 'token yang sudah logout tidak boleh diterima lagi');
});

test('logout satu sesi tidak memengaruhi sesi lain', async () => {
  const a = signAdminTokenWithJti('admin');
  const b = signAdminTokenWithJti('admin');

  await revokeAdminSession(a.jti);

  assert.equal(verifyAdminHeader(fakeRequest(a.token)).ok, false, 'sesi A harus mati');
  assert.equal(verifyAdminHeader(fakeRequest(b.token)).ok, true, 'sesi B harus tetap hidup');
});

test('git dengan tanda tangan salah tetap ditolak, dicabut atau belum', () => {
  const signed = signAdminTokenWithJti('admin');
  const parts = signed.token.split('.');
  // Ubah jti tanpa menandatangani ulang.
  const tampered = [parts[0], parts[1], 'f'.repeat(24), parts[3]].join('.');
  assert.equal(verifyAdminHeader(fakeRequest(tampered)).ok, false, 'jti tidak boleh bisa ditukar');
});

test('token kedaluwarsa ditolak', () => {
  const signed = signAdminTokenWithJti('admin');
  const parts = signed.token.split('.');
  const past = [parts[0], String(Date.now() - 1000), parts[2], parts[3]].join('.');
  assert.equal(verifyAdminHeader(fakeRequest(past)).ok, false);
});

test('token lama tanpa jti (nonce acak) tetap berlaku', async () => {
  /*
   * Kompatibilitas: token yang sudah beredar sebelum pembaruan ini memakai
   * `nonce` acak yang tidak pernah tercatat. Token semacam itu tidak bisa
   * dicabut, tetapi TIDAK boleh langsung ditolak — kalau ditolak, semua admin
   * yang sedang login akan terlempar keluar pada saat deploy.
   */
  const crypto = await import('node:crypto');
  const actorB64 = Buffer.from('admin').toString('base64url');
  const exp = Date.now() + ADMIN_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${actorB64}.${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', process.env.ADMIN_SECRET!).update(payload).digest('hex');

  const result = verifyAdminHeader(fakeRequest(`${payload}.${sig}`));
  assert.equal(result.ok, true, 'token lama harus tetap berlaku agar deploy tidak mengunci admin');
});

test('umur sesi yang tercatat sama dengan umur token', () => {
  const signed = signAdminTokenWithJti('admin');
  const expFromToken = Number(signed.token.split('.')[1]);
  assert.equal(expFromToken, signed.expiresAt);
  const days = (signed.expiresAt - Date.now()) / (24 * 60 * 60 * 1000);
  assert.ok(Math.abs(days - 7) < 0.01, `token harus berlaku 7 hari, terukur ${days} hari`);
});
