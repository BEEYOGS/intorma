import { ArrowRight, BellOff } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { NotificationCenter } from '../../components/notifications/NotificationCenter';
import { AppLink } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';

export function NotificationsPage() {
  const customer = getSavedCustomer();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1 bg-[var(--v2-bg-base)]">
        <div className="shell py-6 md:py-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-[0.5px] border-[var(--v2-border-muted)] pb-5">
            <div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                <AppLink href="/" className="hover:text-[var(--v2-text-base)]">Beranda</AppLink>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--v2-text-muted)]">Notifikasi</span>
              </nav>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                Notifikasi
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Kabar pesanan, balasan studio, dan status pembayaran dalam satu riwayat.
              </p>
            </div>
            <AppLink href="/chat" className="comfort-target oc-btn oc-btn-neutral h-9 px-3 text-xs">
              Buka pesan
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>

          {customer?.wa ? (
            <NotificationCenter mode="customer" customerWa={customer.wa} />
          ) : (
            <div className="mx-auto max-w-lg rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-6 text-center sm:p-8">
              <span className="mx-auto grid size-11 place-items-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)]">
                <BellOff aria-hidden="true" className="size-5 text-[var(--v2-text-muted)]" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                Notifikasi terikat ke akun pelanggan
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--v2-text-muted)]">
                Masuk dengan nomor WhatsApp pemesan untuk melihat riwayat notifikasi dan mengatur
                preferensinya.
              </p>
              <AppLink href="/portal" className="oc-btn oc-btn-primary mt-5 h-10 px-4 text-xs font-semibold">
                Masuk ke portal
                <ArrowRight aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
