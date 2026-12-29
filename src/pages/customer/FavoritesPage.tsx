import React, { useMemo } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  CreditCard,
  Heart,
  ImagePlus,
  Package,
  Palette,
  Printer,
  Shapes,
  Shirt,
  ShoppingBag,
  Sparkles,
  Sticker,
} from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { useToast } from '../../components/ui/Toast';
import { priceLabel } from '../../lib/pricing';
import type { Service } from '../../lib/types';

function serviceIcon(svc: Service): React.ComponentType<{ className?: string }> {
  switch (svc.id) {
    case 'logo':
      return Shapes;
    case 'poster':
    case 'poster-a3':
    case 'poster-a2':
      return ImagePlus;
    case 'feed':
    case 'thumbnail':
    case 'foto-produk':
      return Camera;
    case 'kemasan':
      return Package;
    case 'kartu-nama':
    case 'id-card':
    case 'kartu-pos':
      return CreditCard;
    case 'stiker-vinyl':
    case 'stiker-label':
      return Sticker;
    case 'kaos-dtf':
      return Shirt;
    case 'spanduk-flexi':
    case 'x-banner':
      return Printer;
    default:
      if (svc.category === 'design') return Palette;
      if (svc.category === 'print') return Printer;
      return Sparkles;
  }
}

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
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell flex flex-col gap-4 py-6 sm:flex-row sm:items-end sm:justify-between md:py-7">
            <div className="max-w-2xl">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                <AppLink href="/" className="hover:text-[var(--v2-text-base)]">
                  Beranda
                </AppLink>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--v2-text-muted)]">Favorit</span>
              </nav>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                Favorit saya
              </h1>
              <p className="mt-1 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Layanan yang ditandai dari katalog, tersimpan di perangkat ini untuk dipesan nanti.
              </p>
            </div>
            {services.length > 0 && (
              <button type="button" onClick={handleAddAll} className="oc-btn oc-btn-neutral h-10 shrink-0 px-3.5 text-xs">
                <ShoppingBag aria-hidden="true" className="size-3.5" />
                <span>Semua ke keranjang</span>
              </button>
            )}
          </div>
        </section>

        <section className="shell py-6 pb-16 md:py-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
              {services.length > 0
                ? String(services.length).padStart(2, '0') + ' layanan tersimpan'
                : 'Belum ada layanan favorit'}
            </p>
            <AppLink
              href="/katalog"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
            >
              <span>Jelajahi katalog</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>

          {services.length === 0 ? (
            <div className="flex flex-col items-center rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-6 py-14 text-center">
              <span className="inline-flex size-10 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]">
                <Heart aria-hidden="true" className="size-4" />
              </span>
              <h2 className="mt-4 text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                Daftar favorit masih kosong.
              </h2>
              <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-[var(--v2-text-muted)]">
                Tekan ikon hati pada layanan di katalog untuk menyimpannya di sini.
              </p>
              <AppLink href="/katalog" className="oc-btn oc-btn-primary mt-5 h-10 px-4 text-xs font-semibold">
                <span>Buka katalog</span>
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </AppLink>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => {
                const inCart = cart.some((item) => item.serviceId === service.id);
                const Icon = serviceIcon(service);
                const categoryLabel =
                  service.category === 'design'
                    ? 'Desain'
                    : service.category === 'print'
                      ? 'Cetak'
                      : 'Konsultasi';
                return (
                  <article
                    key={service.id}
                    className="group flex h-full flex-col rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5 transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[#1e1e1e]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]">
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <span className="oc-tag uppercase">{categoryLabel}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                          ±{service.days}h
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemove(service.id, service.name)}
                          aria-label={'Hapus ' + service.name + ' dari favorit'}
                          aria-pressed
                          className="relative inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-warning-fg)] transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--v2-sidebar-hover)]"
                        >
                          <Heart aria-hidden="true" className="size-3.5 [&_path]:fill-current" />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                      {service.name}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                      {service.blurb}
                    </p>

                    <div className="mt-auto pt-4">
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--v2-border-muted)] pt-3.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                          {priceLabel(service).replace(/^Mulai\s+/i, '')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAddToCart(service.id, service.name)}
                            aria-label={'Tambah ' + service.name + ' ke keranjang'}
                            aria-pressed={inCart}
                            className={`oc-btn oc-btn-icon h-9 w-9 ${
                              inCart
                                ? 'oc-btn-neutral border-[var(--v2-border-strong)] text-[var(--v2-text-base)]'
                                : 'oc-btn-neutral'
                            }`}
                          >
                            {inCart ? (
                              <Check aria-hidden="true" className="size-3.5" />
                            ) : (
                              <ShoppingBag aria-hidden="true" className="size-3.5" />
                            )}
                          </button>
                          <AppLink
                            href={'/order?layanan=' + service.id}
                            className="oc-btn oc-btn-primary h-9 px-3 text-xs font-semibold"
                          >
                            <span>Pesan</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
