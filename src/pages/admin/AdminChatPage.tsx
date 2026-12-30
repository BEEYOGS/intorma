import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Inbox Studio">
      <div className="mb-2 flex items-center justify-between gap-2 lg:hidden">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          WhatsApp · Sinkron langsung
        </p>
      </div>
      <div className="h-[max(460px,calc(100dvh-10.5rem-env(safe-area-inset-bottom,0px)))] lg:h-[calc(100dvh-6.25rem)]">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
