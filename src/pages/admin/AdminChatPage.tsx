import { AdminShell } from '../../components/layout/AdminShell';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { useApp } from '../../lib/router';

export function AdminChatPage() {
  const { location } = useApp();
  const params = new URLSearchParams(location.search);
  const conversationId = params.get('chat') ?? undefined;

  return (
    <AdminShell active="messages" title="Pesan pelanggan">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 lg:mb-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Inbox studio · WhatsApp sync
          </p>
          <h2 className="mt-0.5 font-display text-lg font-semibold tracking-[-0.02em] sm:text-xl">
            Percakapan pelanggan
          </h2>
        </div>
        <p className="hidden max-w-md text-xs leading-relaxed text-[var(--text-muted)] md:block">
          Kontak, nama profil, foto, dan riwayat chat tersinkron langsung dengan WhatsApp GoWA.
        </p>
      </div>
      <div className="h-[max(420px,calc(100dvh-13.5rem-env(safe-area-inset-bottom,0px)))] lg:h-[calc(100dvh-10.25rem)]">
        <ChatWorkspace
          mode="admin"
          initialConversationId={conversationId}
          className="h-full"
        />
      </div>
    </AdminShell>
  );
}
