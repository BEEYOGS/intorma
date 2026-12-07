import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { sql } from "@/lib/db";
import { can } from "@/lib/permissions";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const guard = await requireAdminPermission("reports.export");
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 60);

  const pages = [
    { title: "Pesanan", url: "/admin" },
    { title: "Analitik", url: "/admin/analitik" },
    { title: "Pelanggan", url: "/admin/pelanggan" },
    { title: "Layanan & harga", url: "/admin/layanan" },
    { title: "Log aktivitas", url: "/admin/audit" },
    { title: "Pengaturan", url: "/admin/pengaturan" },
    { title: "intorma.dev", url: "/admin/dev" },
    { title: "Lihat situs", url: "/" },
  ].filter(
    // Halaman lain sudah dilindungi izin reports.export dari guard.route ini.
    (p) =>
      (p.url !== "/admin/dev" || can(guard.actor.role, "dev.console")) &&
      (!q || p.title.toLowerCase().includes(q.toLowerCase())),
  );

  if (!q) {
    return NextResponse.json({ pages, orders: [], services: [] });
  }

  const like = `%${q}%`;
  const [orders, services] = await Promise.all([
    sql.query(
      `select code, name, status from orders
       where code ilike $1 or name ilike $1 or wa ilike $1
       order by created_at desc limit 8`,
      [like],
    ),
    sql.query(
      `select id, name, active from services
       where id ilike $1 or name ilike $1
       order by sort asc, name asc limit 8`,
      [like],
    ),
  ]);

  return NextResponse.json({
    pages,
    orders: orders.map((r) => ({ code: r.code, name: r.name, status: r.status })),
    services: services.map((r) => ({ id: r.id, name: r.name, active: r.active })),
  });
}