import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { ChatThread } from "@/components/ChatThread";
import { currentAdmin, requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";
import { chatTablesReady, isMember, loadMessagePage, partnerPresence } from "@/lib/chat-store";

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

  const [page, presence] = await Promise.all([
    loadMessagePage(conversationId, key, {}),
    partnerPresence(conversationId, key),
  ]);

  return (
    <AdminShell active="messages">
      <ChatThread
        conversationId={conversationId}
        actor={key}
        partnerName={presence?.name ?? "Pelanggan"}
        backHref="/admin/pesan"
        initialMessages={page.messages}
        initialHasMore={page.hasMore}
        initialCursor={page.nextCursor}
      />
    </AdminShell>
  );
}
