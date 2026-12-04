import React, { useMemo } from 'react';
import { ArrowRight, Heart, ShoppingBag } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { EmptyState } from '../../components/ui/EmptyState';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { GeistSection } from '../../components/ui/GeistGrid';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { priceLabel } from '../../lib/pricing';

export function FavoritesPage() {
  const { bootstrap, favorites, toggleFavorite, cart, addToCart, navigate } = useApp();
  const { showToast } = useToast();

  const services = useMemo(
    () => bootstrap.services.filter((service) => favorites.includes(service.id)),
    [bootstrap.services, favorites],
  );

  const handleRemove = (id: string, name: string) => {
    toggleFavorite(id);
    showToast(`${name} dihapus dari favorit.`, 'info');
  };

  const handleAddToCart = (id: string, name: string) => {
    addToCart(id);
    showToast(`${name} ditambahkan ke keranjang.`, 'success');
  };

  const handleAddAll = () => {
    if (services.length === 0) return;
    services.forEach((service) => addToCart(service.id));
    showToast(`${services.length} layanan favorit ditambahkan ke keranjang.`, 'success');
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <GeistSection>
          <div className="flex flex-col gap-6 px-6 py-10 sm:px-10 sm:py-12 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs text-[var(--text-muted)]">Favorit Saya</p>
              <h1 className="mt-2 max-w-2xl font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                Simpan yang menarik, pesan saat siap.
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Layanan yang Anda tandai dengan hati dari katalog. Favorit tersimpan di perangkat
                ini, jadi tetap ada saat Anda kembali lagi.
              </p>
            </div>
            {services.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleAddAll}>
                <ShoppingBag aria-hidden="true" className="size-3.5" />
                <span>Semua ke keranjang</span>
              </Button>
            )}
          </div>
        </GeistSection>

        <GeistSection subtle>
          <div className="p-6 sm:p-10">
            <div className="mb-5 flex items-center justify-between gap-3">
              <p className="font-mono text-xs text-[var(--text-muted)]">
                {services.length > 0
                  ? `${services.length} layanan favorit`
                  : 'Belum ada layanan favorit'}
              </p>
              <AppLink
                href="/katalog"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span>Jelajahi katalog</span>
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>

            {services.length === 0 ? (
              <EmptyState
                title="Daftar favorit masih kosong"
                description="Tekan ikon hati pada kartu layanan di katalog untuk menyimpannya di sini."
                actionLabel="Buka katalog"
                onAction={() => navigate('/katalog')}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service) => {
                  const inCart = cart.some((item) => item.serviceId === service.id);
                  return (
                    <article
                      key={service.id}
                      className="flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div>
                        <div className="relative">
                          <AppLink
                            href={`/order?layanan=${service.id}`}
                            aria-label={`Pesan ${service.name}`}
                            className="block w-full"
                          >
                            <ServiceIllustration service={service} className="h-32 w-full" />
                          </AppLink>
                          <button
                            type="button"
                            onClick={() => handleRemove(service.id, service.name)}
                            aria-label={`Hapus ${service.name} dari favorit`}
                            aria-pressed
                            className="comfort-target absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)]/90 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Heart aria-hidden="true" className="size-3.5 fill-red-500 text-red-500" />
                          </button>
                        </div>

                        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>
                            {service.category === 'design'
                              ? 'Desain'
                              : service.category === 'print'
                                ? 'Cetak'
                                : 'Konsultasi'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">± {service.days} hari</span>
                        </div>

                        <h2 className="mt-1.5 font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                          {service.name}
                        </h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {service.blurb}
                        </p>
                      </div>

                      <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-[var(--text-muted)]">Harga mulai</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                            {priceLabel(service)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <AppLink
                            href={`/order?layanan=${service.id}`}
                            className="comfort-target inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                          >
                            <span>Pesan</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                          <button
                            type="button"
                            onClick={() => handleAddToCart(service.id, service.name)}
                            aria-label={`Tambah ${service.name} ke keranjang`}
                            aria-pressed={inCart}
                            className={`comfort-target inline-flex size-9 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                              inCart
                                ? 'border-[#0070f3] bg-[#0070f3]/10 text-[#0070f3] dark:text-[#3291ff]'
                                : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <ShoppingBag aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </GeistSection>
      </main>

      <Footer />
    </div>
  );
}
