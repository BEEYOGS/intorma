import { redirect } from "next/navigation";
import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { CustomerNotificationSettings } from "@/components/CustomerNotificationSettings";
import { ChatConversationList } from "@/components/ChatConversationList";
import { getCustomer } from "@/lib/customer-auth";
import { listConversations } from "@/lib/chat-store";
import { notificationPreferences } from "@/lib/notification-store";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Notifikasi",
  robots: { index: false, follow: false },
};

export default async function CustomerNotificationsPage() {
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");

  const actor = { kind: "customer" as const, id: customer.id };
  const [preferences, conversations] = await Promise.all([
    notificationPreferences("customer", customer.id),
    listConversations(actor),
  ]);
  const muted = conversations.filter((item) => item.muted).length;

  return (
    <div className="min-h-dvh">
      <TopBar />
      <div className="wrap max-w-2xl py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Pengaturan</p>
            <h1 className="display text-2xl sm:text-3xl">Notifikasi</h1>
          </div>
          <Link href="/portal" className="btn btn-ghost min-h-12 text-xs sm:min-h-10">
            Kembali ke portal
          </Link>
        </div>

        <div className="mt-6">
          <CustomerNotificationSettings
            publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? ""}
            initial={preferences}
          />
        </div>

        <section className="mt-6" aria-labelledby="pref-chat-heading">
          <h2 id="pref-chat-heading" className="eyebrow mb-2">Percakapan</h2>
          <p className="mb-3 text-xs text-mute">
            {muted > 0
              ? `${muted} percakapan sedang dibisukan. Buka percakapan untuk mengaktifkan lagi.`
              : "Semua percakapan mengirim notifikasi."}
          </p>
          <ChatConversationList
            conversations={conversations}
            baseHref="/akun/pesan"
            emptyTitle="Belum ada percakapan"
            emptyDescription="Percakapan muncul setelah kamu menghubungi tim in.torma."
          />
        </section>
      </div>
    </div>
  );
}
