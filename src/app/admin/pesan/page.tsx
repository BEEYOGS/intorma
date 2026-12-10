import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { ChatConversationList } from "@/components/ChatConversationList";
import { currentAdmin, requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { chatTablesReady, listConversations } from "@/lib/chat-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesan pelanggan", robots: { index: false } };

export default async function AdminMessagesPage() {
  // Peran apa pun yang boleh memperbarui pesanan boleh membalas pelanggan.
  const guard = await requireAdminPermission(TAB_PERMISSIONS.messages);
  if ("error" in guard) redirect("/admin/login");
  const actor = await currentAdmin();
  if (!actor?.id) redirect("/admin/login");

  const ready = await chatTablesReady();
  const key = { kind: "admin" as const, id: Number(actor.id) };
  const conversations = ready ? await listConversations(key) : [];
  const totalUnread = conversations.reduce((sum, item) => sum + item.unread, 0);

  return (
    <AdminShell active="messages">
      <div className="wrap py-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Layanan pelanggan</p>
            <h1 className="display text-2xl sm:text-3xl">Pesan</h1>
            <p className="mt-1 text-sm text-mute">
              {!ready
                ? "Fitur pesan aktif setelah migrasi basis data diterapkan."
                : totalUnread > 0
                  ? `${totalUnread} pesan belum dibaca dari pelanggan.`
                  : "Semua pesan pelanggan sudah dibaca."}
            </p>
          </div>
        </div>

        <div className="mt-6">
          <ChatConversationList
            conversations={conversations}
            baseHref="/admin/pesan"
            emptyTitle="Belum ada pesan"
            emptyDescription="Percakapan muncul setelah pelanggan mengirim pesan pertama."
          />
        </div>
      </div>
    </AdminShell>
  );
}
