import { ArrowRight, MessageSquare } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { AppLink } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';

export function ChatPage({ conversationId }: { conversationId?: string }) {
  const customer = getSavedCustomer();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />
      <main id="konten" className="flex-1 bg-[var(--bg-subtle)]">
        <div className="shell flex flex-col py-3 sm:py-5 md:py-7">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4 sm:gap-3">
            <div>
              <p className="eyebrow">Ruang komunikasi</p>
              <h1 className="display-3 mt-1 sm:mt-2">Pesan.</h1>
              <p className="mt-1 hidden max-w-xl text-sm text-[var(--text-secondary)] sm:block">
                Bicarakan brief, revisi, dan progres cetak langsung dengan tim studio. Riwayatnya
                tersimpan di portalmu.
              </p>
            </div>
            <AppLink href="/portal" className="btn btn-outline btn-sm">
              Portal klien
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>

          {customer?.wa ? (
            <div className="h-[max(360px,calc(100dvh-10.5rem-env(safe-area-inset-bottom,0px)))] sm:h-[max(460px,calc(100dvh-14.5rem))] md:h-[calc(100svh-18rem)]">
              <ChatWorkspace
                mode="customer"
                customerWa={customer.wa}
                initialConversationId={conversationId}
                className="h-full"
              />
            </div>
          ) : (
            <div className="card mx-auto mt-8 max-w-lg p-8 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]">
                <MessageSquare aria-hidden="true" className="size-5 text-[var(--text-muted)]" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em]">
                Masuk dulu untuk membuka pesan
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Gunakan nomor WhatsApp yang dipakai saat memesan. Percakapan hanya dapat dibuka
                oleh pemilik nomor tersebut.
              </p>
              <AppLink href="/portal" className="btn btn-primary mt-5">
                Masuk ke portal
                <ArrowRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
