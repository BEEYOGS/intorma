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
import { resolveCustomerCaller } from '../lib/customer-session';
import { customerLookupLimiter } from '../lib/rate-limit';
import { storeRepo } from '../store';
import type { InboxThread } from '../../src/lib/types';

export function mountInboxRoutes(app: express.Express): void {
  app.get('/api/inbox', customerLookupLimiter(), async (req, res) => {
    const isAdmin = verifyAdminHeader(req).ok;
    // Sesi bertanda tangan diperiksa lebih dulu; header lama tetap jalan
    // selama masa migrasi (lihat server/lib/customer-session.ts).
    const caller = isAdmin ? { wa: '', via: 'session' as const } : resolveCustomerCaller(req);
    const wa = caller.wa;
    if (!isAdmin && !wa) {
      return res.status(403).json({ error: 'Akses ditolak: tanpa identitas customer atau admin.' });
    }
    const viewer = isAdmin ? 'studio' : 'customer';
    const threads = await storeRepo
      .listInboxThreads(viewer, { wa: isAdmin ? undefined : wa })
      .catch(
        logger.swallow<InboxThread[]>([], {
          msg: 'listInboxThreads failed',
          fields: { viewer },
        }),
      );
    const totalUnread = threads.reduce((sum, thread) => sum + thread.unread, 0);
    res.set('cache-control', 'no-store');
    // Hitungan pesan pesanan di sini; /api/chat/unread menambahkan pesan chat
    // dengan fungsi yang sama (`storeRepo.getUnreadTotals`).
    res.json({ viewer, threads, totalUnread });
  });
}
