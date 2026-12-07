/** Pure normalizers for admin BI sections. No DB or user data is stored here. */

export type PromoImpactRow = {
  code: string;
  orders: number;
  discount: number;
  revenue: number;
};

export type RetentionRow = {
  cohort: string;
  customers: number;
  retained: number;
  rate: number;
};

function nonNegativeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function normalizePromoRows(rows: Array<Record<string, unknown>>): PromoImpactRow[] {
  return rows
    .map((row) => ({
      code: String(row.code ?? "").trim().toUpperCase(),
      orders: nonNegativeInt(row.orders),
      discount: nonNegativeInt(row.discount),
      revenue: nonNegativeInt(row.revenue),
    }))
    .filter((row) => row.code && row.orders > 0)
    .sort((a, b) => b.orders - a.orders || b.discount - a.discount)
    .slice(0, 6);
}

export function retentionRate(retained: number, customers: number): number {
  if (customers <= 0) return 0;
  const rate = Math.round((Math.max(0, retained) / customers) * 100);
  return Math.min(100, Math.max(0, Number.isFinite(rate) ? rate : 0));
}

export function normalizeRetentionRows(rows: Array<Record<string, unknown>>): RetentionRow[] {
  return rows
    .map((row) => {
      const cohort = String(row.cohort ?? "");
      const customers = nonNegativeInt(row.customers);
      const retained = Math.min(nonNegativeInt(row.retained), customers);
      return { cohort, customers, retained, rate: retentionRate(retained, customers) };
    })
    .filter((row) => /^\d{4}-\d{2}$/.test(row.cohort) && row.customers > 0)
    .sort((a, b) => b.cohort.localeCompare(a.cohort))
    .slice(0, 6);
}
