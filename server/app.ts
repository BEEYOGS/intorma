/**
 * Orkestrator aplikasi Express.
 *
 * Titik masuk tipis: keamanan dasar + parser body + request logging, lalu
 * mount semua router per-resource dari ./routes/*. Logika handler ada di
 * masing-masing modul agar file ini mudah dibaca dan diuji.
 */
import express from 'express';
import helmet from 'helmet';
import { logger, newRequestId } from './logger';
import { CSP_HEADER, buildCsp } from './lib/csp';
import { mountPublicRoutes } from './routes/public';
import { mountOrderRoutes } from './routes/orders';
import { mountPaymentRoutes } from './routes/payment';
import { mountQuoteRoutes } from './routes/quote';
import { mountDriveRoutes } from './routes/drive';
import { mountWaRoutes } from './routes/wa';
import { mountCustomerRoutes } from './routes/customers';
import { mountReviewRoutes } from './routes/reviews';
import { mountShippingRoutes } from './routes/shipping';
import { mountIntegrationsExtRoutes } from './routes/integrations-ext';
import { mountErpExtRoutes } from './routes/erp-ext';
import { mountAdminRoutes } from './routes/admin';
import { pushRoutes } from './routes/push';
import { mountInboxRoutes } from './routes/inbox';
import { mountChatRoutes } from './routes/chat';
import { mountNotificationRoutes } from './routes/notifications';
import { mountConfigRoutes } from './routes/config';
import { mountOpsRoutes } from './routes/ops';
import { mountOpsExtRoutes } from './routes/ops-ext';
import { mountV4MetaRoutes } from './routes/v4-meta';

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (helmet). KontenPreview & storefront masih di domain yang sama,
  // dan tidak memuat iframe pihak ketiga, jadi default CSP sudah cukup.
  app.use(
    helmet({
      contentSecurityPolicy: false, // CSP dipasang di bawah dari satu sumber kebenaran (server/lib/csp.ts)
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  // CSP: kebijakan ketat untuk produksi; pelonggaran hanya untuk HMR Vite di dev.
  // HTML statis di Vercel dilayani dari vercel.json dengan nilai yang sama (dijaga tes paritas).
  app.use((_req, res, next) => {
    res.setHeader(
      CSP_HEADER,
      buildCsp(process.env.NODE_ENV === 'production' ? 'production' : 'development'),
    );
    next();
  });

  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

  // Request logger + ID correlation
  app.use((req, res, next) => {
    const id = newRequestId();
    (req as express.Request & { id?: string }).id = id;
    res.setHeader('x-request-id', id);
    const started = Date.now();
    res.on('finish', () => {
      logger.info('http', {
        reqId: id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
      });
    });
    next();
  });

  mountPublicRoutes(app);
  mountQuoteRoutes(app);
  mountOrderRoutes(app);
  mountPaymentRoutes(app);
  mountDriveRoutes(app);
  mountWaRoutes(app);
  mountCustomerRoutes(app);
  mountReviewRoutes(app);
  mountShippingRoutes(app);
  mountIntegrationsExtRoutes(app);
  mountErpExtRoutes(app);
  mountAdminRoutes(app);
  mountInboxRoutes(app);
  pushRoutes(app);
  mountChatRoutes(app);
  mountNotificationRoutes(app);
  mountConfigRoutes(app);
  mountOpsRoutes(app);
  mountOpsExtRoutes(app);
  mountV4MetaRoutes(app);

  return app;
}
