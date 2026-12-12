import Link from "next/link";
import { redirect } from "next/navigation";
import { logoutCustomer } from "@/app/actions";
import { ProfileForm } from "@/components/ProfileForm";
import { ReorderButton } from "@/components/ReorderButton";
import { SecurityForm } from "@/components/SecurityForm";
import { SelectMenu } from "@/components/SelectMenu";
import { TopBar } from "@/components/TopBar";
import { StartConversationButton } from "@/components/StartConversationButton";
import { StatusBadge } from "@/components/Chrome";
import { EmptyState } from "@/components/StateView";
import { getCustomer } from "@/lib/customer-auth";
import { sql } from "@/lib/db";
import { rupiah, tanggal } from "@/lib/format";
import { STATUS_META, isStatus, type Status } from "@/lib/status";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Portal klien",
  robots: { index: false, follow: false },
};

type PortalOrder = {
  id: number;
  code: string;
  status: string;
  price: number | null;
  paid: boolean;
  created_at: string | Date;
  service_id: string | null;
  service: string | null;
  qty: number | null;
  width_cm: number | null;
  height_cm: number | null;
};

export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { q, status } = await searchParams;
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");

  const orders = (await sql`
    select o.id, o.code, o.status, o.price, o.paid, o.created_at, o.service_id,
      o.qty, o.width_cm, o.height_cm,
      coalesce(s.name, o.service_label) as service
    from orders o left join services s on s.id = o.service_id
    where o.customer_id = ${customer.id}
    order by o.created_at desc
    limit 50
  `) as unknown as PortalOrder[];

  const unpaid = orders.filter((o) => o.price != null && !o.paid).length;
  const done = orders.filter((o) => o.status === "selesai").length;

  const filteredOrders = orders.filter((order) => {
    const matchStatus =
      !status ||
      status === "all" ||
      (status === "unpaid" && order.price != null && !order.paid) ||
      (status === "done" && order.status === "selesai") ||
      (status === "pending" && order.status === "menunggu");
    const matchQuery =
      !q ||
      `${order.code} ${order.service ?? ""}`.toLowerCase().includes(q.trim().toLowerCase());
    return matchStatus && matchQuery;
  });

  return (
    <div className="animate-in">
      <TopBar />
      <div className="wrap py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="eyebrow mb-1">Portal klien</p>
            <h1 data-motion="headline" className="display text-2xl sm:text-3xl">Halo, {customer.name.split(" ")[0]}.</h1>
            <p className="mt-1 text-sm text-mute">Pantau dan kelola pesananmu dari sini.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StartConversationButton />
            <Link href="/akun/pesan" className="btn btn-ghost min-h-12 text-xs sm:min-h-10">Pesan</Link>
            <Link href="/akun/notifikasi" className="btn btn-ghost min-h-12 text-xs sm:min-h-10">Notifikasi</Link>
            <Link href="/portal/files" className="btn btn-ghost min-h-12 text-xs sm:min-h-10">File saya</Link>
            <Link href="/order" className="btn btn-primary min-h-12 text-xs sm:min-h-10">+ Pesan baru</Link>
            <form action={logoutCustomer}>
              <button className="btn btn-ghost min-h-12 text-xs sm:min-h-10">Keluar</button>
            </form>
          </div>
        </div>

        <div data-motion-stagger className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          {[
            { label: "Total pesanan", value: String(orders.length), filter: "all" },
            { label: "Menunggu bayar", value: String(unpaid), filter: "unpaid" },
            { label: "Selesai", value: String(done), filter: "done" },
            { label: "Total nilai", value: rupiah(orders.reduce((sum, o) => sum + Number(o.price ?? 0), 0)), filter: "" },
          ].map(({ label, value, filter }) => {
            const params = new URLSearchParams();
            if (q) params.set("q", q);
            if (filter) params.set("status", filter);
            const suffix = params.toString();
            const content = (
              <>
                <p className="text-xs text-[var(--text-3)]">{label}</p>
                <p className="mono mt-2 text-xl font-semibold text-[var(--text)]">{value}</p>
              </>
            );
            if (!filter) return <div key={label} data-motion="reveal" className="bg-[var(--panel)] p-4">{content}</div>;
            const active = (status ?? "all") === filter;
            return (
              <Link
                key={label}
                data-motion="reveal"
                href={`/portal${suffix ? `?${suffix}` : ""}`}
                aria-current={active ? "page" : undefined}
                className={`block bg-[var(--panel)] p-4 transition-colors hover:bg-white/[0.03] ${active ? "ring-1 ring-inset ring-accent/40" : ""}`}
              >
                {content}
              </Link>
            );
          })}
        </div>

        <form method="GET" className="mt-6 flex flex-wrap items-end gap-3">
          <label className="min-w-[12rem] flex-1">
            <span className="label">Cari pesanan</span>
            <input name="q" defaultValue={q ?? ""} placeholder="Kode atau nama layanan…" className="field" />
          </label>
          <label className="w-full sm:w-auto">
            <span className="label">Status</span>
            <SelectMenu
              name="status"
              defaultValue={status ?? "all"}
              className="field cursor-pointer"
              options={[
                { value: "all", label: "Semua" },
                { value: "unpaid", label: "Belum dibayar" },
                { value: "done", label: "Selesai" },
                { value: "pending", label: "Menunggu" },
              ]}
            />
          </label>
          <button type="submit" className="btn btn-ghost min-h-12 px-4 text-sm">Filter</button>
          {(q || (status && status !== "all")) && (
            <a href="/portal" className="btn btn-ghost min-h-12 px-4 text-sm">Reset</a>
          )}
        </form>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
          <section data-motion="reveal" className="card overflow-hidden">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <p className="eyebrow">Riwayat</p>
              <h2 className="mt-1 text-base font-medium text-[var(--text)]">Pesanan kamu</h2>
            </div>
            {filteredOrders.length === 0 ? (
              <div className="p-4 sm:p-6">
                {orders.length === 0 ? (
                  <EmptyState
                    compact
                    title="Belum ada pesanan."
                    description="Pesanan yang terhubung ke akun ini akan tampil di sini."
                    action={
                      <Link href="/order" className="btn btn-primary min-h-12 px-4 text-xs">
                        Buat pesanan pertama
                      </Link>
                    }
                  />
                ) : (
                  <EmptyState
                    compact
                    title="Tidak ada pesanan yang cocok."
                    description="Ubah kata kunci atau status, lalu cari lagi."
                    action={
                      <a href="/portal" className="btn btn-ghost min-h-12 px-4 text-xs">
                        Reset filter
                      </a>
                    }
                  />
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {filteredOrders.map((order) => {
                  const st = (isStatus(order.status) ? order.status : "menunggu") as Status;
                  return (
                    <li key={order.id} className="flex flex-wrap items-center justify-between gap-4 p-4 transition-colors hover:bg-white/[0.02]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <Link href={`/lacak/${order.code}`} className="mono text-sm font-medium text-[var(--text)] hover:underline">
                            {order.code}
                          </Link>
                          <StatusBadge color={STATUS_META[st].color} label={STATUS_META[st].label} status={st} compact />
                        </div>
                        <p className="mt-1 text-sm text-mute">
                          {order.service ?? "Layanan"} · {tanggal(order.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-right">
                          <p className="mono text-sm font-medium text-[var(--text)]">
                            {order.price != null ? rupiah(Number(order.price)) : "—"}
                          </p>
                          <p className="text-xs text-mute">{order.paid ? "Lunas" : order.price != null ? "Belum dibayar" : "Menunggu harga"}</p>
                        </div>
                        {order.price != null && !order.paid && (
                          <Link href={`/bayar/${order.code}`} className="btn btn-primary !h-12 !px-3 text-xs">
                            Bayar
                          </Link>
                        )}
                        <ReorderButton serviceId={order.service_id} qty={order.qty} widthCm={order.width_cm} heightCm={order.height_cm} />
                        <Link href={`/lacak/${order.code}`} className="btn btn-ghost !h-12 !px-3 text-xs">
                          Lacak
                        </Link>
                        <a
                          href={`/api/nota/${order.code}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-ghost !h-12 !px-3 text-xs"
                        >
                          Nota PDF
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="card p-5">
            <p className="eyebrow mb-4">Profil</p>
            <ProfileForm customer={customer} />
            <p className="mt-5 border-t border-[var(--border)] pt-4 text-xs leading-5 text-mute">
              Nomor WhatsApp yang tersimpan dipakai untuk mengirim kode pesanan dan kabar progres.
            </p>
          </aside>
        </div>

        <section className="card mt-6 p-5 sm:p-6">
          <p className="eyebrow mb-1">Keamanan akun</p>
          <h2 className="text-base font-medium text-[var(--text)]">Kata sandi & perangkat</h2>
          <div className="mt-5">
            <SecurityForm />
          </div>
        </section>
      </div>
    </div>
  );
}
