import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Heart, Menu, Minus, Moon, Plus, ShoppingBag, Sun, Trash2, Type, X } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { BrandLogo } from '../ui/BrandLogo';
import { formatWaDisplay, rupiah, waHref } from '../../lib/format';
import { CART_MAX_QTY } from '../../lib/cart';

const NAV_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Kalkulator' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/ulasan', label: 'Ulasan' },
  { href: '/faq', label: 'FAQ' },
] as const;

export function Header() {
  const {
    location,
    bootstrap,
    cart,
    updateCartItemQty,
    removeFromCart,
    clearCart,
    favorites,
    theme,
    toggleTheme,
    comfort,
    toggleComfort,
  } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const cartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setCartOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (!cartOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (cartRef.current && !cartRef.current.contains(event.target as Node)) {
        setCartOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCartOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cartOpen]);

  const cartDetails = useMemo(
    () =>
      cart.flatMap((item) => {
        const service = bootstrap.services.find((entry) => entry.id === item.serviceId);
        return service ? [{ item, service }] : [];
      }),
    [cart, bootstrap.services],
  );
  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  const firstItem = cartDetails[0];
  const badgeLabel = totalQty > 99 ? '99+' : String(totalQty);

  return (
    <header
      className={`no-print sticky top-0 z-50 border-b border-[var(--border)] transition-[background-color,backdrop-filter] duration-150 ${
        scrolled
          ? 'bg-white/82 dark:bg-black/82 backdrop-blur-xl'
          : 'bg-white/95 dark:bg-black/95 backdrop-blur-md'
      }`}
    >
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:border focus:border-[var(--border-strong)] focus:bg-[var(--bg)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--text-primary)]"
      >
        Lewati ke konten utama
      </a>
      <div className="mx-auto flex h-14 md:h-16 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <AppLink
          href="/"
          aria-label="in.torma beranda"
          className="inline-flex items-center whitespace-nowrap shrink-0"
        >
          <BrandLogo className="h-5 md:h-[22px] w-auto" />
        </AppLink>

        {/* Zone 2: Primary Navigation Links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => {
            const active =
              location.pathname === item.href ||
              location.pathname.startsWith(item.href + '/');
            return (
              <AppLink
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'text-[var(--text-primary)] underline underline-offset-8 decoration-[var(--accent)] decoration-2'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </AppLink>
            );
          })}
        </nav>

        {/* Zone 3: Mobile Menu + Display + Favorites + Cart + Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1 border-r border-[var(--border)] pr-2 mr-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
              title={theme === 'dark' ? 'Tema terang' : 'Tema gelap'}
              className="comfort-target inline-flex size-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun aria-hidden="true" className="size-4" />
              ) : (
                <Moon aria-hidden="true" className="size-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleComfort}
              aria-label={comfort ? 'Nonaktifkan teks besar' : 'Aktifkan teks besar'}
              aria-pressed={comfort}
              title="Ukuran teks"
              className={`comfort-target inline-flex size-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                comfort
                  ? 'bg-[#0070f3]/10 text-[#0070f3] dark:text-[#3291ff]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Type aria-hidden="true" className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileOpen((prev) => !prev);
              setCartOpen(false);
            }}
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            aria-controls="navigasi-mobile"
            className="comfort-target inline-flex size-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer md:hidden"
          >
            {mobileOpen ? (
              <X aria-hidden="true" className="size-4" />
            ) : (
              <Menu aria-hidden="true" className="size-4" />
            )}
          </button>

          <AppLink
            href="/favorit"
            aria-label={`Buka favorit, ${favorites.length} layanan`}
            className="comfort-target relative hidden sm:inline-flex size-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Heart
              aria-hidden="true"
              className={`size-4 ${favorites.length > 0 ? 'fill-rose-500 text-rose-500' : ''}`}
            />
            {favorites.length > 0 && (
              <span
                key={favorites.length}
                className="badge-pop absolute -right-1.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-semibold leading-none text-white"
              >
                {favorites.length > 99 ? '99+' : favorites.length}
              </span>
            )}
          </AppLink>

          <div ref={cartRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setCartOpen((prev) => !prev);
                setMobileOpen(false);
              }}
              aria-label={`Buka keranjang, ${totalQty} item`}
              aria-expanded={cartOpen}
              aria-haspopup="dialog"
              className="comfort-target relative inline-flex size-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ShoppingBag aria-hidden="true" className="size-4" />
              {totalQty > 0 && (
                <span
                  key={totalQty}
                  className="badge-pop absolute -right-1.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#0070f3] px-1 font-mono text-[10px] font-semibold leading-none text-white"
                >
                  {badgeLabel}
                </span>
              )}
            </button>

            {cartOpen && (
              <div
                role="dialog"
                aria-label="Keranjang belanja"
                className="absolute right-0 z-50 mt-2 w-[min(21rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                  <div>
                    <p className="font-display text-sm font-semibold">Keranjang</p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {cartDetails.length} layanan · {totalQty} item
                    </p>
                  </div>
                  {cartDetails.length > 0 && (
                    <button
                      type="button"
                      onClick={clearCart}
                      className="comfort-target inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 aria-hidden="true" className="size-3" />
                      <span>Kosongkan</span>
                    </button>
                  )}
                </div>

                {cartDetails.length === 0 ? (
                  <div className="space-y-3 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Keranjang masih kosong
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      Tambahkan layanan dari katalog untuk menyusun kebutuhan cetakmu.
                    </p>
                    <AppLink
                      href="/katalog"
                      onClick={() => setCartOpen(false)}
                      className="comfort-target inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                    >
                      <span>Jelajahi katalog</span>
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </AppLink>
                  </div>
                ) : (
                  <>
                    <ul className="max-h-72 divide-y divide-[var(--border)] overflow-y-auto">
                      {cartDetails.map(({ item, service }) => (
                        <li key={item.serviceId} className="space-y-2.5 px-4 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <AppLink
                              href={`/order?layanan=${service.id}&qty=${item.qty}`}
                              onClick={() => setCartOpen(false)}
                              className="text-sm font-medium text-[var(--text-primary)] transition-colors hover:text-[#0070f3]"
                            >
                              {service.name}
                            </AppLink>
                            <button
                              type="button"
                              onClick={() => removeFromCart(service.id)}
                              aria-label={`Hapus ${service.name} dari keranjang`}
                              className="comfort-target inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 aria-hidden="true" className="size-3.5" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex items-center rounded-md border border-[var(--border)]">
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(service.id, item.qty - 1)}
                                aria-label={`Kurangi jumlah ${service.name}`}
                                className="comfort-target inline-flex size-7 items-center justify-center rounded-l-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Minus aria-hidden="true" className="size-3" />
                              </button>
                              <span
                                aria-live="polite"
                                className="w-8 text-center font-mono text-xs tabular-nums"
                              >
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(service.id, item.qty + 1)}
                                disabled={item.qty >= CART_MAX_QTY}
                                aria-label={`Tambah jumlah ${service.name}`}
                                className="comfort-target inline-flex size-7 items-center justify-center rounded-r-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Plus aria-hidden="true" className="size-3" />
                              </button>
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              mulai {rupiah(service.price_from)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {firstItem && (
                      <div className="space-y-2 border-t border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--text-secondary)]">Total item</span>
                          <span className="font-mono tabular-nums font-medium">{totalQty} item</span>
                        </div>
                        <AppLink
                          href={`/order?layanan=${firstItem.service.id}&qty=${firstItem.item.qty}`}
                          onClick={() => setCartOpen(false)}
                          className="comfort-target inline-flex w-full items-center justify-center gap-2 rounded-md bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                          <span>Pesan {firstItem.service.name}</span>
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </AppLink>
                        <p className="text-center text-[10px] leading-relaxed text-[var(--text-muted)]">
                          Harga final dihitung berdasarkan spesifikasi di halaman pesanan.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <AppLink
            href="/order"
            className="comfort-target inline-flex h-9 items-center justify-center whitespace-nowrap shrink-0 rounded-md bg-neutral-950 px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 max-[359px]:hidden"
          >
            Mulai Pesan
          </AppLink>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="navigasi-mobile"
          className="border-t border-[var(--border)] bg-[var(--bg)] md:hidden"
        >
          <div className="mx-auto max-w-[1200px] px-4 py-4 sm:px-6">
            <nav aria-label="Navigasi seluler" className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map((item) => {
                const active =
                  location.pathname === item.href ||
                  location.pathname.startsWith(item.href + '/');
                return (
                  <AppLink
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`comfort-target flex items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'border-[#0070f3]/35 bg-[#0070f3]/[0.06] text-[#0070f3] dark:text-[#38bdf8]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </AppLink>
                );
              })}
            </nav>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <AppLink
                href="/favorit"
                onClick={() => setMobileOpen(false)}
                className="comfort-target inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <Heart
                  aria-hidden="true"
                  className={`size-4 ${favorites.length > 0 ? 'fill-rose-500 text-rose-500' : ''}`}
                />
                <span>Favorit</span>
                {favorites.length > 0 && (
                  <span className="ml-auto font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {favorites.length > 99 ? '99+' : favorites.length}
                  </span>
                )}
              </AppLink>
              <AppLink
                href="/portal"
                onClick={() => setMobileOpen(false)}
                className="comfort-target inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <ShoppingBag aria-hidden="true" className="size-4" />
                <span>Portal Klien</span>
              </AppLink>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="comfort-target inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun aria-hidden="true" className="size-4" />
                ) : (
                  <Moon aria-hidden="true" className="size-4" />
                )}
                <span>Tema {theme === 'dark' ? 'terang' : 'gelap'}</span>
              </button>
              <button
                type="button"
                onClick={toggleComfort}
                aria-pressed={comfort}
                className={`comfort-target inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  comfort
                    ? 'bg-[#0070f3]/10 text-[#0070f3] dark:text-[#3291ff]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Type aria-hidden="true" className="size-4" />
                <span>Teks besar</span>
              </button>
            </div>

            <AppLink
              href="/order"
              onClick={() => setMobileOpen(false)}
              className="comfort-target mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
            >
              <span>Mulai Pesan</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </AppLink>

            <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
              Butuh bantuan?{' '}
              <a
                href={waHref(
                  bootstrap.settings.waNumber,
                  'Halo in.torma, saya ingin bertanya tentang layanan desain dan cetak.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="comfort-target font-medium text-[#0070f3] underline underline-offset-4 dark:text-[#38bdf8]"
              >
                WhatsApp {formatWaDisplay(bootstrap.settings.waNumber)}
              </a>
            </p>
          </div>
        </div>
      )}
    </header>
  );
}
