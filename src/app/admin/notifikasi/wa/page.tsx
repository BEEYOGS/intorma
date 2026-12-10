import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { OutboxTable } from "@/components/OutboxTable";
import { requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { sql } from "@/lib/db";
import { summarizeOutbox } from "@/lib/notification-health";

export const dynamic = "force-dynamic";
export const metadata = { title: "Antrean WhatsApp", robots: { index: false } };

type OutboxRow = {
  id: string;
  to_number: string;
  status: string;
  attempts: number;
  last_error: string;
  next_attempt_at: string;
  created_at: string;
  sent_at: string | null;
  preview: string;
};

export default async function NotifikasiPage() {
  const guard = await requireAdminPermission(TAB_PERMISSIONS.notifications);
  if ("error" in guard) redirect("/admin/login");

  const rows = (await sql`
    select id::text as id,
      to_number,
      status,
      attempts,
      coalesce(last_error, '') as last_error,
      next_attempt_at::text as next_attempt_at,
      created_at::text as created_at,
      sent_at::text as sent_at,
      left(content, 160) as preview
    from wa_outbox
    order by case status when 'pending' then 0 when 'failed' then 1 else 2 end, id desc
    limit 100
  `) as unknown as OutboxRow[];
  const summary = summarizeOutbox(rows, Date.now());

  return (
    <AdminShell active="notifications">
      <div data-motion="reveal-left">
        <p className="eyebrow">Notifikasi</p>
        <h1 className="display mt-4 text-4xl sm:text-5xl">Antrean WhatsApp</h1>
        <p className="mt-2 text-sm text-mute">
          Pantau pesan yang menunggu, gagal, atau sudah terkirim. Nomor tujuan disamarkan.
        </p>
        <Link href="/admin/notifikasi" className="btn btn-ghost mt-4 inline-flex min-h-10 text-xs">
          Kembali ke pusat notifikasi
        </Link>
      </div>

      <div data-motion-stagger className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Menunggu" value={summary.pending} hint="termasuk yang belum jatuh tempo" />
        <Metric label="Jatuh tempo" value={summary.overdue} hint="siap diambil wa-agent" />
        <Metric label="Gagal" value={summary.failed} hint="habis percobaan otomatis" />
        <Metric label="Terkirim" value={summary.sent} hint="dari 100 entri terakhir" />
      </div>

      <section data-motion="reveal" className="mt-8">
        <h2 className="text-sm font-semibold">Riwayat antrean</h2>
        <div data-motion="reveal" className="mt-4">
          <OutboxTable rows={rows} />
        </div>
      </section>
    </AdminShell>
  );
}

function Metric({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div data-motion="reveal" className="rounded-tag-lg border border-line bg-panel/50 p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/60">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs text-mute">{hint}</p>
    </div>
  );
}
