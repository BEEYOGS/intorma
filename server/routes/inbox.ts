/**
 * Kotak masuk pesan.
 *
 * Percakapan sendiri sudah ada per pesanan (`/api/orders/:code/messages`).
 * Rute ini hanya menambahkan daftar lintas-pesanan agar admin dan pelanggan
 * tidak perlu membuka pesanan satu per satu.
 *
 * Identitas tidak pernah diambil dari body: admin dari bearer token, pelanggan
 * dari header `x-customer-wa`. Untuk pelanggan, filter kepemilikan ada di query
 * (`o.wa = $2`), bukan di pemanggil.
 */
import express from 'express';
import { logger } from '../logger';
import { verifyAdminHeader } from '../lib/middleware';
import { customerLookupLimiter } from '../lib/rate-limit';
import { normalizeWA } from '../../src/lib/format';
import { storeRepo } from '../store';

export function mountInboxRoutes(app: express.Express): void {
  app.get('/api/inbox', customerLookupLimiter(), async (req, res) => {
    const isAdmin = verifyAdminHeader(req).ok;
    const wa = normalizeWA(String(req.get('x-customer-wa') ?? ''));
    if (!isAdmin && !wa) {
      return res.status(403).json({ error: 'Akses ditolak: tanpa identitas customer atau admin.' });
    }
    const viewer = isAdmin ? 'studio' : 'customer';
    const threads = await storeRepo
      .listInboxThreads(viewer, { wa: isAdmin ? undefined : wa })
      .catch(
        logger.swallow([], { msg: 'listInboxThreads failed', fields: { viewer } }),
      );
    const totalUnread = threads.reduce((sum, thread) => sum + thread.unread, 0);
    res.set('cache-control', 'no-store');
    res.json({ viewer, threads, totalUnread });
  });
}
