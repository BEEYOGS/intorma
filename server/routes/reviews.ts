/**
 * Public review submission endpoint.
 * - POST /api/reviews — submit ulasan; jika orderCode ada, harus cocok & order.selesai.
 */
import express from 'express';
import { storeRepo } from '../store';
import { isValidCode, normalizeCode } from '../../src/lib/format';
import { isOrderOwnedBy } from '../../src/lib/customer';
import { verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { writeLimiter } from '../lib/rate-limit';

export function mountReviewRoutes(app: express.Express): void {
  // Submit customer review
  app.post('/api/reviews', writeLimiter(), async (req, res) => {
    const { orderCode, name, role, rating, comment } = req.body ?? {};
    const cleanComment = String(comment ?? '').trim();
    const cleanName = String(name ?? '').trim();
    const cleanRole = String(role ?? 'Pelanggan in.torma').trim() || 'Pelanggan in.torma';
    const score = Number(rating ?? 5);
    if (cleanName.length < 2 || cleanName.length > 80 || cleanComment.length < 8 || cleanComment.length > 1000) {
      return res.status(400).json({ error: 'Nama harus 2–80 karakter dan ulasan 8–1000 karakter.' });
    }
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return res.status(400).json({ error: 'Nilai ulasan harus bilangan bulat 1–5.' });
    }
    if (orderCode) {
      const code = normalizeCode(String(orderCode));
      if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
      const order = await storeRepo.getOrderByCode(code);
      const isAdmin = verifyAdminHeader(req).ok;
      if (!order || (!isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa))) {
        return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
      }
      if (order.status !== 'selesai') {
        return res.status(409).json({ error: 'Ulasan hanya dapat dikirim setelah pesanan selesai.' });
      }
    }
    const review = await storeRepo.createReview({
      orderCode: orderCode ? normalizeCode(String(orderCode)) : undefined,
      name: cleanName,
      role: cleanRole.slice(0, 80),
      rating: score,
      comment: cleanComment,
    });
    await storeRepo.addAudit('pelanggan', 'REVIEW_SUBMITTED', review.order_code || review.name, cleanComment);
    res.status(201).json({ review });
  });
}
