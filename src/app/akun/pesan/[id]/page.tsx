import { redirect } from "next/navigation";
import { ChatThread } from "@/components/ChatThread";
import { chatTablesReady, isMember, listConversations, loadMessagePage, partnerPresence } from "@/lib/chat-store";
import { getCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Percakapan",
  robots: { index: false, follow: false },
};

export default async function CustomerThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const conversationId = Number(id);
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");
  if (!Number.isInteger(conversationId) || conversationId <= 0) redirect("/akun/pesan");
  if (!(await chatTablesReady())) redirect("/akun/pesan");

  const actor = { kind: "customer" as const, id: customer.id };
  // Keanggotaan diverifikasi server; id di URL tidak pernah dipercaya.
  if (!(await isMember(conversationId, actor))) redirect("/akun/pesan");

  // Riwayat diambil di server agar pelanggan langsung melihat pesan terakhir
  // tanpa menunggu polling pertama. Halaman lebih lama dimuat dari klien.
  const [conversations, page, presence] = await Promise.all([
    listConversations(actor),
    loadMessagePage(conversationId, actor, {}),
    partnerPresence(conversationId, actor),
  ]);
  const current = conversations.find((item) => item.id === conversationId);

  return (
    <div className="min-h-dvh">
      <ChatThread
        conversationId={conversationId}
        actor={actor}
        partnerName={presence?.name ?? current?.otherName ?? "Tim in.torma"}
        backHref="/akun/pesan"
        initialMessages={page.messages}
        initialHasMore={page.hasMore}
        initialCursor={page.nextCursor}
        hasTopBar={false}
      />
    </div>
  );
}
