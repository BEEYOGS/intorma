import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { buildCustomerSummaries } from '../../../../src/lib/analytics';
import { rolesHavePermission } from '../../../../src/lib/rbac';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const canViewAll = rolesHavePermission(auth.roles, 'dashboard:all');
  const isFieldOnly =
    rolesHavePermission(auth.roles, 'field:view') &&
    !rolesHavePermission(auth.roles, 'order:review') &&
    !rolesHavePermission(auth.roles, 'production:view_queue');

  const [allOrders, services, promos, reviews, settings, audits, messageUnread, proofStatus] =
    await Promise.all([
      storeRepo.getOrders(),
      storeRepo.getServices(true),
      storeRepo.getPromos(false),
      storeRepo.getReviews(false),
      storeRepo.getSettings(),
      canViewAll ? storeRepo.getAudits(60) : Promise.resolve([]),
      storeRepo.getStudioUnreadMessageCounts(),
      storeRepo.getLatestProofStatusByOrder(),
    ]);
  const orders = isFieldOnly ? allOrders.filter((o) => o.workflow.field.enabled) : allOrders;
  const customers = isFieldOnly ? [] : buildCustomerSummaries(orders);

  return NextResponse.json({
    orders,
    services,
    promos,
    reviews,
    customers,
    settings,
    audits,
    messageUnread,
    proofStatus,
  });
}
