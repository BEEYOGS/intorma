import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { NotificationInbox } from "@/components/NotificationInbox";
import { NotificationPreferencesForm } from "@/components/NotificationPreferencesForm";
import { getCustomer } from "@/lib/customer-auth";
import { chatTablesReady } from "@/lib/chat-store";
import { listNotifications, notificationPreferences } from "@/lib/notification-store";
import { normalizeNotificationHref } from "@/lib/notification-center";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Notifikasi",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 50;

export default async function CustomerNotificationsPage() {
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");

  // Tabel notifikasi dibuat oleh migrasi chat; sebelum itu jalankan, halaman ini
  // menjelaskan keadaannya alih-alih melempar error 500.
  const ready = await chatTablesReady().catch(() => false);
  const [items, preferences] = ready
    ? await Promise.all([
        listNotifications("customer", customer.id, PAGE_SIZE),
        notificationPreferences("customer", customer.id),
      ])
    : [[], null];

  return (
    <div className="min-h-dvh">
      <TopBar />
      <div className="wrap py-8 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Akun</p>
            <h1 className="display text-2xl sm:text-3xl">Notifikasi</h1>
            <p className="mt-1 max-w-prose text-sm text-mute">
              Update status pesanan, pembayaran, dan balasan pesan dari tim in.torma.
            </p>
          </div>
          <Link href="/akun/pesan" className="btn btn-ghost min-h-11 text-xs">
            Buka pesan
          </Link>
        </header>

        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="min-w-0">
            {ready ? (
              <NotificationInbox
                initial={items.map((item) => ({
                  id: item.id,
                  category: item.category,
                  title: item.title,
                  body: item.body,
                  href: normalizeNotificationHref(item.href, "/akun"),
                  createdAt: item.createdAt,
                  readAt: item.readAt,
                }))}
              />
            ) : (
              <div className="rounded-[var(--radius-sharp)] border border-dashed border-[var(--border)] p-8 text-center">
                <Bell aria-hidden className="mx-auto h-5 w-5 text-[var(--text-3)]" />
                <p className="mt-2 text-xs text-[var(--text-3)]">
                  Pusat notifikasi belum siap di server ini. Coba lagi beberapa saat lagi.
                </p>
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-4">
            {ready && preferences ? (
              <NotificationPreferencesForm initial={preferences} scope="customer" />
            ) : null}
            <p className="text-2xs leading-5 text-[var(--text-3)]">
              Pratinjau pesan mati secara default agar isi percakapan tidak muncul di layar kunci. Aktifkan hanya
              bila perangkatmu pribadi.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
