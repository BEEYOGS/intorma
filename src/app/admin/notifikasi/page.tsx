import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { NotificationPreferencesForm } from "@/components/NotificationPreferencesForm";
import { PushNotificationControl } from "@/components/PushNotificationControl";
import { UnreadNotificationList } from "@/components/UnreadNotificationList";
import { requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { currentAdmin } from "@/lib/auth";
import {
  listNotifications,
  notificationPreferences,
  notificationTablesReady,
  unreadNotificationCount,
} from "@/lib/notification-store";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/lib/notification-center";
import { summarizeOutbox } from "@/lib/notification-health";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifikasi", robots: { index: false } };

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

/**
 * Pusat notifikasi admin: pesan masuk, ringkasan antrean WhatsApp, dan preferensi.
 * Antrean WhatsApp lengkap tetap di /admin/notifikasi/wa.
 */
export default async function NotifikasiPage() {
  const guard = await requireAdminPermission(TAB_PERMISSIONS.notifications);
  if ("error" in guard) redirect("/admin/login");
  const admin = await currentAdmin();
  if (!admin?.id) redirect("/admin/login");

  const adminId = Number(admin.id);
  // Tabel notifikasi baru ada setelah migrasi diterapkan. Kalau belum, halaman ini
  // tetap harus berfungsi sebagai pemantau antrean WhatsApp, bukan 500.
  const centerReady = await notificationTablesReady();
  const [notifications, unread, preferences, outboxRows] = await Promise.all([
    centerReady ? listNotifications("admin", adminId, 50) : Promise.resolve([]),
    centerReady ? unreadNotificationCount("admin", adminId) : Promise.resolve(0),
    centerReady ? notificationPreferences("admin", adminId) : Promise.resolve(DEFAULT_NOTIFICATION_PREFERENCES),
    sql`
      select id::text as id, to_number, status, attempts,
        coalesce(last_error, '') as last_error,
        next_attempt_at::text as next_attempt_at,
        created_at::text as created_at,
        sent_at::text as sent_at,
        left(content, 160) as preview
      from wa_outbox
      where status in ('pending', 'failed')
      order by case status when 'pending' then 0 else 1 end, id desc
      limit 100
    ` as unknown as OutboxRow[],
  ]);
  const outbox = summarizeOutbox(outboxRows, Date.now());

  return (
    <AdminShell active="notifications">
      <div data-motion="reveal-left">
        <p className="eyebrow">Notifikasi</p>
        <h1 className="display mt-4 text-4xl sm:text-5xl">Pusat notifikasi</h1>
        <p className="mt-2 text-sm text-mute">
          {!centerReady
            ? "Pusat notifikasi belum aktif di server ini; antrean WhatsApp tetap dapat dipantau."
            : unread > 0
              ? `${unread} notifikasi belum dibaca.`
              : "Semua notifikasi sudah dibaca."}
        </p>
      </div>

      <div data-motion-stagger className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {centerReady && <Metric label="Belum dibaca" value={unread} hint="di panel ini" />}
        <Metric label="WA menunggu" value={outbox.pending} hint="termasuk yang belum jatuh tempo" />
        <Metric label="WA jatuh tempo" value={outbox.overdue} hint="siap diambil wa-agent" />
        <Metric label="WA gagal" value={outbox.failed} hint="habis percobaan otomatis" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section data-motion="reveal" aria-labelledby="notif-list">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="notif-list" className="text-sm font-semibold">Terbaru</h2>
            <Link href="/admin/notifikasi/wa" className="btn btn-ghost min-h-10 text-xs">
              Antrean WhatsApp
            </Link>
          </div>
          <div className="mt-4">
            {centerReady ? (
              <UnreadNotificationList initial={notifications} />
            ) : (
              <p className="rounded-[var(--radius-sharp)] border border-dashed border-[var(--border)] p-8 text-center text-xs text-[var(--text-3)]">
                Pusat notifikasi akan tampil setelah migrasi basis data diterapkan.
              </p>
            )}
          </div>
        </section>

        <div className="space-y-6">
          {centerReady && <NotificationPreferencesForm initial={preferences} />}
          <section className="card p-4 sm:p-5" aria-labelledby="notif-device">
            <h2 id="notif-device" className="eyebrow">Perangkat ini</h2>
            <p className="mt-2 text-xs leading-5 text-mute">
              Notifikasi push dikirim hanya ke perangkat yang kamu aktifkan di bawah.
            </p>
            <div className="mt-3">
              <PushNotificationControl publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? ""} />
            </div>
          </section>
        </div>
      </div>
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
