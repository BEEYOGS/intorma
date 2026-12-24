import { ArrowRight, BellOff } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { NotificationCenter } from '../../components/notifications/NotificationCenter';
import { AppLink } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';

export function NotificationsPage() {
  const customer = getSavedCustomer();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />
      <main id="konten" className="flex-1 bg-[var(--bg-subtle)]">
        <div className="shell max-w-5xl py-7 md:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Kotak masuk</p>
              <h1 className="display-3 mt-2">Notifikasi.</h1>
              <p className="mt-1 max-w-xl text-sm text-[var(--text-secondary)]">
                Kabar pesanan, balasan studio, dan status pembayaran dalam satu riwayat.
              </p>
            </div>
            <AppLink href="/chat" className="btn btn-outline btn-sm">
              Buka pesan
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>

          {customer?.wa ? (
            <NotificationCenter mode="customer" customerWa={customer.wa} />
          ) : (
            <div className="card mx-auto max-w-lg p-8 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]">
                <BellOff aria-hidden="true" className="size-5 text-[var(--text-muted)]" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em]">
                Notifikasi terikat ke akun pelanggan
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Masuk dengan nomor WhatsApp pemesan untuk melihat riwayat notifikasi dan mengatur
                preferensinya.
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
