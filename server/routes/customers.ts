/**
 * Customer-facing route handlers (tanpa kode pesanan):
 * - POST /api/customers/lookup — cari pesanan dari nomor WA
 * - POST /api/customer/auth — buka portal berdasarkan nomor WA
 */
import express from 'express';
import { storeRepo } from '../store';
import { logger } from '../logger';
import {
  isOrderOwnedBy,
  parseCustomerQuery,
  toCustomerOrderMatch,
  toCustomerPortalOrder,
} from '../../src/lib/customer';
import { normalizeWA } from '../../src/lib/format';
import { authLimiter, customerLookupLimiter } from '../lib/rate-limit';
import { customerSessionCookie, issueCustomerSession } from '../lib/customer-session';
import type { Order } from '../../src/lib/types';

export function mountCustomerRoutes(app: express.Express): void {
  // Cari pesanan dari nomor WA (pelacakan tanpa kode). Nama tidak pernah membuka daftar pesanan.
 app.post('/api/customers/lookup', customerLookupLimiter(), async (req, res) => {
 const raw = String(req.body?.query ?? '').trim();
 if (raw.length < 2) {
 return res.status(400).json({ error: 'Masukkan kode pesanan atau nomor WhatsApp.' });
 }
 const parsed = parseCustomerQuery(raw);
 if (parsed.kind !== 'wa') {
 return res.json({
 kind: parsed.kind === 'code' ? 'code' : 'none',
 query: raw,
 customer: null,
 matches: [],
 notice:
 parsed.kind === 'code'
 ? 'Masukkan kode pesanan lengkap (INT-DDMMYY001) untuk membuka pesanan.'
 : 'Untuk melihat pesanan, masukkan nomor WhatsApp yang dipakai saat memesan.',
 });
 }
 const orders = (await storeRepo.getOrdersByWa(parsed.wa).catch(
   logger.swallow<Order[]>([], { msg: 'getOrdersByWa failed', fields: { wa: parsed.wa } }),
 )).filter((o) =>
 isOrderOwnedBy(o, parsed.wa),
 );
 const customer = orders.length
 ? await storeRepo.upsertCustomer({ wa: parsed.wa, name: orders[0].name }).catch(
   logger.swallow(null, { msg: 'upsert customer failed (customers lookup)', fields: { wa: parsed.wa } }),
 )
 : null;
 res.json({
 kind: orders.length ? 'wa' : 'none',
 query: raw,
 customer,
 matches: orders.slice(0, 12).map(toCustomerOrderMatch),
 notice: orders.length ? undefined : 'Belum ada pesanan dengan nomor WhatsApp ini.',
 });
 });

 // Portal pelanggan: daftar pesanan berdasarkan nomor WA (wajib).
  app.post('/api/customer/auth', authLimiter(), async (req, res) => {
 const wa = normalizeWA(String(req.body?.wa ?? ''));
 const name = String(req.body?.name ?? '').trim();
 if (!wa) {
 return res.status(400).json({ error: 'Masukkan nomor WhatsApp yang dipakai saat memesan.' });
 }
 const orders = await storeRepo.getOrdersByWa(wa);
 const registered = await storeRepo.getCustomerProfile(wa).catch(
   logger.swallow(null, { msg: 'getCustomerProfile failed', fields: { wa } }),
 );
 const resolvedName = registered?.name || orders[0]?.name || name || 'Pelanggan in.torma';
 if (orders.length) {
 await storeRepo.upsertCustomer({ wa, name: resolvedName }).catch(
   logger.swallow(null, { msg: 'upsert customer failed (customer auth)', fields: { wa } }),
 );
 }
 // Sesi hanya diterbitkan bila nomor ini benar-benar memiliki pesanan, sehingga
 // nomor acak tidak mendapat token yang bisa dipakai menebak.
 const session = orders.length ? issueCustomerSession(wa) : null;
 if (session) {
 res.set('Set-Cookie', customerSessionCookie(session.token));
 res.set('Cache-Control', 'no-store');
 }
 res.json({
 customer: { name: resolvedName, wa },
 // Proyeksi eksplisit: jangan pernah mengirim dokumen Order mentah ke pelanggan.
 orders: orders.map(toCustomerPortalOrder),
 notice: orders.length ? undefined : 'Belum ada pesanan tercatat untuk nomor ini.',
 session: session ? { token: session.token, expiresAt: session.expiresAt } : null,
 });
 });
}
