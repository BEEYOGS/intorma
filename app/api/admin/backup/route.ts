import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const [orders, services, promos, reviews, settings, inventoryItems, suppliers, purchaseOrders] =
    await Promise.all([
      storeRepo.getOrders(),
      storeRepo.getServices(true),
      storeRepo.getPromos(false),
      storeRepo.getReviews(false),
      storeRepo.getSettings(),
      storeRepo.getInventoryItems(),
      storeRepo.getSuppliers(true),
      storeRepo.getPurchaseOrders(500),
    ]);

  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);
  await storeRepo.addAudit(auth.actor, 'DB_BACKUP_EXPORTED', 'backup', `Export JSON ${orders.length} order`);

  const payload = {
    meta: {
      app: 'in.torma',
      version: 1,
      exportedAt,
      exportedBy: auth.actor,
      counts: {
        orders: orders.length,
        services: services.length,
        promos: promos.length,
        reviews: reviews.length,
        inventoryItems: inventoryItems.length,
        suppliers: suppliers.length,
        purchaseOrders: purchaseOrders.length,
      },
    },
    data: {
      orders,
      services,
      promos,
      reviews,
      settings,
      inventoryItems,
      suppliers,
      purchaseOrders,
    },
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="intorma-backup-${dateStamp}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
