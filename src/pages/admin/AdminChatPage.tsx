import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Inbox Studio" fullBleed>
      <div className="min-h-0 flex-1">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          frameless
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
