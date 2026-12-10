import Link from "next/link";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { ChatConversationList } from "@/components/ChatConversationList";
import { ChatUnavailable } from "@/components/ChatUnavailable";
import { ensureCustomerChat } from "@/lib/chat-command";
import { chatTablesReady, listConversations } from "@/lib/chat-store";
import { getCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Pesan",
  robots: { index: false, follow: false },
};

export default async function CustomerMessagesPage() {
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");

  if (!(await chatTablesReady())) {
    return (
      <div className="min-h-dvh">
        <TopBar />
        <ChatUnavailable backHref="/portal" backLabel="Kembali ke portal" />
      </div>
    );
  }

  // Percakapan dibuat saat pertama dibuka sehingga tidak ada panggilan DB ekstra
  // untuk pelanggan yang belum pernah memakai chat.
  await ensureCustomerChat(customer.id).catch(() => null);
  const actor = { kind: "customer" as const, id: customer.id };
  const conversations = await listConversations(actor);

  return (
    <div className="min-h-dvh">
      <TopBar />
      <div className="wrap py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Bantuan</p>
            <h1 className="display text-2xl sm:text-3xl">Pesan</h1>
            <p className="mt-1 text-sm text-mute">Tanya langsung tim in.torma soal pesananmu.</p>
          </div>
          <Link href="/portal" className="btn btn-ghost min-h-12 text-xs sm:min-h-10">
            Kembali ke portal
          </Link>
        </div>

        <div className="mt-6">
          <ChatConversationList
            conversations={conversations}
            baseHref="/akun/pesan"
            emptyTitle="Belum ada percakapan"
            emptyDescription="Kirim pertanyaan pertama dari halaman pesanan atau tombol bantuan."
          />
        </div>
      </div>
    </div>
  );
}
