import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Inbox Studio">
      <div className="mb-1.5 flex items-center justify-between gap-2 lg:hidden">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
          WhatsApp · Sinkron langsung
        </p>
      </div>
      <div className="h-[max(460px,calc(100dvh-9.75rem-env(safe-area-inset-bottom,0px)))] lg:h-[calc(100dvh-5.75rem)]">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
