import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Pesan pelanggan">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Inbox studio
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-[-0.02em]">
            Percakapan pelanggan
          </h2>
        </div>
        <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
          Balasan tersimpan di portal pelanggan. Buka percakapan dari nomor WhatsApp yang sudah
          memiliki pesanan.
        </p>
      </div>
      <div className="h-[max(520px,calc(100dvh-13.5rem))] lg:h-[calc(100dvh-12rem)]">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
