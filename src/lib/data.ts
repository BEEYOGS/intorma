import { sql } from "@/lib/db";

export type ProductStats = {
  services: number;
  orders: number;
  menunggu: number;
  dikerjakan: number;
  selesi: number;
};

export type LatestJob = {
  id: number;
  code: string;
  name: string;
  status: string;
  created_at: Date | string;
};

export async function getProductStats(): Promise<ProductStats> {
  const rows = await sql`
    select
      (select count(*)::int from services) as services,
      (select count(*)::int from orders) as orders,
      (select count(*)::int from orders where status = 'menunggu') as menunggu,
      (select count(*)::int from orders where status = 'dikerjakan') as dikerjakan,
      (select count(*)::int from orders where status = 'selesai') as selesi`;
  const r = (rows[0] ?? {}) as Record<string, number>;
  return {
    services: Number(r.services ?? 0),
    orders: Number(r.orders ?? 0),
    menunggu: Number(r.menunggu ?? 0),
    dikerjakan: Number(r.dikerjakan ?? 0),
    selesi: Number(r.selesi ?? 0),
  };
}

export async function getLatestJobs(): Promise<LatestJob[]> {
  const rows = await sql`
    select id, code, name, status, created_at
    from orders
    order by id desc
    limit 6`;
  return (rows as Array<LatestJob>) ?? [];
}

export type PublicActivity = {
  id: number;
  service: string;
  status: string;
  created_at: Date | string;
};

/**
 * Umpan aktivitas publik sengaja tidak memilih nama pelanggan atau kode pesanan.
 * Kode pesanan adalah kunci dukungan; menampilkannya ke publik memudahkan
 * pengumpulan data dan peniruan identitas. Admin tetap memakai getLatestJobs().
 */
export async function getPublicActivity(limit = 6): Promise<PublicActivity[]> {
  const rows = await sql`
    select id, coalesce(nullif(service_label, ''), 'Pesanan') as service, status, created_at
    from orders
    where status <> 'batal'
    order by id desc
    limit ${Math.min(12, Math.max(1, limit))}`;
  return (rows as Array<PublicActivity>) ?? [];
}
