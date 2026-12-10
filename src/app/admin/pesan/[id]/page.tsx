import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { ChatThread } from "@/components/ChatThread";
import { currentAdmin, requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { chatTablesReady, isMember, listConversations, loadMessages } from "@/lib/chat-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Percakapan", robots: { index: false } };

export default async function AdminThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminPermission(TAB_PERMISSIONS.messages);
  if ("error" in guard) redirect("/admin/login");
  const actor = await currentAdmin();
  if (!actor?.id) redirect("/admin/login");

  const { id } = await params;
  const conversationId = Number(id);
  if (!Number.isInteger(conversationId) || conversationId <= 0) redirect("/admin/pesan");
  if (!(await chatTablesReady())) redirect("/admin/pesan");

  const key = { kind: "admin" as const, id: Number(actor.id) };
  if (!(await isMember(conversationId, key))) redirect("/admin/pesan");

  const [conversations, initialMessages] = await Promise.all([
    listConversations(key),
    loadMessages(conversationId, key, { limit: 60 }),
  ]);
  const current = conversations.find((item) => item.id === conversationId);

  return (
    <AdminShell active="messages">
      <ChatThread
        conversationId={conversationId}
        actor={key}
        partnerName={current?.otherName ?? "Pelanggan"}
        backHref="/admin/pesan"
        initialMessages={initialMessages}
      />
    </AdminShell>
  );
}
