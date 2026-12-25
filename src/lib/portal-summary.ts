export interface PortalOrderLite {
  status: string;
  price?: number | null;
  paid?: boolean;
}

export interface PortalSummary {
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalSpent: number;
  unpaidTotal: number;
}

export function summarizePortalOrders(orders: PortalOrderLite[]): PortalSummary {
  let activeOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let totalSpent = 0;
  let unpaidTotal = 0;

  for (const o of orders) {
    if (o.status === 'selesai') completedOrders += 1;
    else if (o.status === 'batal') cancelledOrders += 1;
    else activeOrders += 1;

    const amount = Math.max(0, Math.round(o.price ?? 0));
    if (o.status !== 'batal') {
      totalSpent += amount;
      if (!o.paid) unpaidTotal += amount;
    }
  }

  return {
    totalOrders: orders.length,
    activeOrders,
    completedOrders,
    cancelledOrders,
    totalSpent,
    unpaidTotal,
  };
}
