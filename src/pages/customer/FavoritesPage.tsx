import React, { useMemo } from 'react';
import { ArrowRight, Heart, ShoppingBag } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { ServiceIllustration } from '../../components/ui/ServiceIllustration';
import { useToast } from '../../components/ui/Toast';
import { priceLabel } from '../../lib/pricing';

export function FavoritesPage() {
  const { bootstrap, favorites, toggleFavorite, cart, addToCart } = useApp();
  const { showToast } = useToast();

  const services = useMemo(
    () => bootstrap.services.filter((service) => favorites.includes(service.id)),
    [bootstrap.services, favorites],
  );

  const handleRemove = (id: string, name: string) => {
    toggleFavorite(id);
    showToast(name + ' dihapus dari favorit.', 'info');
  };

  const handleAddToCart = (id: string, name: string) => {
    addToCart(id);
    showToast(name + ' ditambahkan ke keranjang.', 'success');
  };

  const handleAddAll = () => {
    if (services.length === 0) return;
    services.forEach((service) => addToCart(service.id));
    showToast(services.length + ' layanan favorit ditambahkan ke keranjang.', 'success');
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--border)]">
          <div className="surface-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="shell relative py-10 md:py-14">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="eyebrow">Favorit saya</p>
                <h1 className="display-2 mt-3 text-balance">
                  Simpan yang menarik, <span className="text-gradient-brand">pesan saat siap.</span>
                </h1>
                <p className="lede mt-4">
                  Layanan yang kamu tandai dengan hati dari katalog. Favorit tersimpan di perangkat
                  ini, jadi tetap ada saat kamu kembali.
                </p>
              </div>
              {services.length > 0 && (
                <button type="button" onClick={handleAddAll} className="btn btn-outline shrink-0">
                  <ShoppingBag aria-hidden="true" className="size-4" />
                  <span>Semua ke keranjang</span>
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="bg-[var(--bg-subtle)]">
          <div className="shell py-8 md:py-10">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {services.length > 0
                  ? String(services.length).padStart(2, '0') + ' layanan favorit'
                  : 'Belum ada layanan favorit'}
              </p>
              <AppLink
                href="/katalog"
                className="link-underline inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>Jelajahi katalog</span>
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>

            {services.length === 0 ? (
              <div className="card flex flex-col items-center px-6 py-16 text-center">
                <span className="inline-flex size-12 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-secondary)]">
                  <Heart aria-hidden="true" className="size-5" />
                </span>
                <h2 className="mt-5 font-display text-xl font-semibold tracking-[-0.02em]">
                  Daftar favorit masih kosong.
                </h2>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
                  Tekan ikon hati pada kartu layanan di katalog untuk menyimpannya di sini.
                </p>
                <AppLink href="/katalog" className="btn btn-primary btn-sm mt-6">
                  <span>Buka katalog</span>
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </AppLink>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service) => {
                  const inCart = cart.some((item) => item.serviceId === service.id);
                  const categoryLabel =
                    service.category === 'design'
                      ? 'Desain'
                      : service.category === 'print'
                        ? 'Cetak'
                        : 'Konsultasi';
                  return (
                    <article
                      key={service.id}
                      className="group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="relative border-b border-[var(--border)] bg-[var(--bg-subtle)]">
                        <AppLink
                          href={'/order?layanan=' + service.id}
                          aria-label={'Pesan ' + service.name}
                          className="flex h-36 w-full items-center justify-center px-6"
                        >
                          <ServiceIllustration
                            service={service}
                            framed={false}
                            className="h-28 w-full text-[var(--text-primary)]"
                          />
                        </AppLink>
                        <button
                          type="button"
                          onClick={() => handleRemove(service.id, service.name)}
                          aria-label={'Hapus ' + service.name + ' dari favorit'}
                          aria-pressed
                          className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]/90 text-[var(--text-primary)] backdrop-blur transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          <Heart aria-hidden="true" className="size-3.5 [&_path]:fill-current" />
                        </button>
                      </div>

                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="eyebrow">{categoryLabel}</span>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            ± {service.days} hari
                          </span>
                        </div>
                        <h2 className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                          {service.name}
                        </h2>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {service.blurb}
                        </p>

                        <div className="mt-auto pt-5">
                          <div className="flex items-baseline justify-between gap-2 border-t border-[var(--border)] pt-4">
                            <span className="text-[11px] text-[var(--text-muted)]">Mulai dari</span>
                            <span className="font-mono text-sm font-semibold tabular-nums">
                              {priceLabel(service)}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <AppLink
                              href={'/order?layanan=' + service.id}
                              className="btn btn-primary btn-sm flex-1"
                            >
                              <span>Pesan</span>
                              <ArrowRight aria-hidden="true" className="size-3.5" />
                            </AppLink>
                            <button
                              type="button"
                              onClick={() => handleAddToCart(service.id, service.name)}
                              aria-label={'Tambah ' + service.name + ' ke keranjang'}
                              aria-pressed={inCart}
                              className={
                                inCart
                                  ? 'inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                              }
                            >
                              <ShoppingBag aria-hidden="true" className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
