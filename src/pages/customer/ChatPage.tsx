import { ArrowRight, MessageSquare } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { AppLink } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';

export function ChatPage({ conversationId }: { conversationId?: string }) {
  const customer = getSavedCustomer();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1 bg-[var(--v2-bg-base)]">
        <div className="shell flex flex-col py-3 sm:py-5 md:py-7">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4 sm:gap-3">
            <div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                <AppLink href="/" className="hover:text-[var(--v2-text-base)]">Beranda</AppLink>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--v2-text-muted)]">Pesan</span>
              </nav>
              <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-2xl">
                Pesan studio
              </h1>
              <p className="mt-0.5 hidden max-w-xl text-[13px] text-[var(--v2-text-muted)] sm:block">
                Bicarakan brief, revisi, dan progres cetak langsung dengan tim studio. Riwayatnya
                tersimpan di portalmu.
              </p>
            </div>
            <AppLink href="/portal" className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs">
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
            <div className="mx-auto mt-8 max-w-lg rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-6 text-center sm:p-8">
              <span className="mx-auto grid size-11 place-items-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)]">
                <MessageSquare aria-hidden="true" className="size-5 text-[var(--v2-text-muted)]" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                Masuk dulu untuk membuka pesan
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                Gunakan nomor WhatsApp yang dipakai saat memesan. Percakapan hanya dapat dibuka
                oleh pemilik nomor tersebut.
              </p>
              <AppLink href="/portal" className="oc-btn oc-btn-primary mt-5 h-10 px-4 text-xs font-semibold">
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
