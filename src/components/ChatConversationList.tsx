import Link from "next/link";
import { messagePreview } from "@/lib/chat";
import type { ConversationSummary } from "@/lib/chat-store";
import { EmptyState } from "@/components/StateView";

/** Daftar percakapan: server component, tanpa JavaScript klien sama sekali. */

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.floor((Date.now() - then) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

export function ChatConversationList({
  conversations,
  baseHref,
  emptyTitle,
  emptyDescription,
}: {
  conversations: ConversationSummary[];
  baseHref: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (!conversations.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--panel)]">
      {conversations.map((conversation) => {
        const preview = messagePreview(conversation.lastMessagePreview, 90);
        const unreadLabel =
          conversation.unread > 0
            ? `${conversation.unread} pesan belum dibaca. `
            : "";
        return (
          <li key={conversation.id}>
            <Link
              href={`${baseHref}/${conversation.id}`}
              className="flex min-h-16 items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--panel-2)] focus-visible:bg-[var(--panel-2)]"
            >
              <span
                aria-hidden
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--panel-2)] text-xs font-semibold uppercase text-[var(--text-2)]"
              >
                {conversation.otherName.slice(0, 2)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate text-sm ${conversation.unread > 0 ? "font-semibold" : "font-medium"}`}>
                    {conversation.otherName}
                  </span>
                  <span className="shrink-0 text-2xs text-[var(--text-3)]">
                    {relativeTime(conversation.lastMessageAt)}
                  </span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-xs ${conversation.unread > 0 ? "text-[var(--text-2)]" : "text-[var(--text-3)]"}`}>
                    {conversation.lastMessageFromMe && preview ? "Kamu: " : ""}
                    {preview || "Belum ada pesan"}
                  </span>
                  {conversation.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-2xs font-semibold text-white">
                      <span className="sr-only">{unreadLabel}</span>
                      <span aria-hidden>{conversation.unread > 99 ? "99+" : conversation.unread}</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
