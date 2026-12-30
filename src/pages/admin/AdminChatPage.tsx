import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Pesan pelanggan">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2 lg:mb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Inbox studio
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl">
            Percakapan pelanggan
          </h2>
        </div>
        <p className="hidden max-w-md text-xs leading-relaxed text-[var(--text-muted)] md:block">
          Balasan tersimpan di portal pelanggan. Buka percakapan dari nomor WhatsApp yang sudah
          memiliki pesanan.
        </p>
      </div>
      <div className="h-[max(320px,calc(100dvh-15.5rem-env(safe-area-inset-bottom,0px)))] lg:h-[calc(100dvh-12rem)]">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
