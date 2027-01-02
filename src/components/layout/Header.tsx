import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  ChevronDown,
  CircleHelp,
  Heart,
  Home,
  LayoutGrid,
  Menu,
  MessageSquare,
  Minus,
  PackageSearch,
  Plus,
  PlusSquare,
  ShoppingBag,
  Star,
  Trash2,
  X,
} from '../ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';
import { getSavedCustomer } from '../../lib/api';
import { InboxButtons } from './InboxButtons';
import { BrandLogo } from '../ui/BrandLogo';
import { formatWaDisplay, rupiah, waHref } from '../../lib/format';
import { CART_MAX_QTY } from '../../lib/cart';
import { useCollapsedGroups } from '../../lib/use-collapsed-groups';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '../ui/shadcn/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/shadcn/popover';

const NAV_LINKS = [
  { href: '/katalog', label: 'Katalog' },
  { href: '/kalkulator', label: 'Hitung Cetak' },
  { href: '/lacak', label: 'Lacak' },
  { href: '/ulasan', label: 'Ulasan' },
  { href: '/faq', label: 'FAQ' },
] as const;

/**
 * Drawer seluler dikelompokkan seperti sidebar YouTube: "Beranda" sebagai
 * pill utama, lalu grup yang bisa dilipat dengan ikon berwarna + chevron dan
 * garis konektor vertikal untuk anak-anaknya.
 */
const MOBILE_SECTIONS = [
  {
    id: 'belanja',
    label: 'Belanja & hitung',
    icon: LayoutGrid,
    color: 'var(--v2-text-base)',
    soft: 'rgba(255, 255, 255, 0.08)',
    links: [
      { href: '/katalog', label: 'Katalog layanan', hint: 'Semua layanan siap dipesan', icon: LayoutGrid },
      { href: '/order', label: 'Buat pesanan', hint: 'Spesifikasi & estimasi otomatis', icon: PlusSquare },
      { href: '/kalkulator', label: 'Kalkulator cetak', hint: 'Hitung per m² dan per lembar', icon: Calculator },
    ],
  },
  {
    id: 'bantuan',
    label: 'Pesanan & bantuan',
    icon: PackageSearch,
    color: 'var(--v2-info-fg)',
    soft: 'rgba(118, 152, 253, 0.14)',
    links: [
      { href: '/lacak', label: 'Lacak pesanan', hint: 'Status produksi & pembayaran', icon: PackageSearch },
      { href: '/ulasan', label: 'Ulasan klien', hint: 'Cerita dari pelanggan', icon: Star },
      { href: '/faq', label: 'Pertanyaan umum', hint: 'Harga, file, pembayaran', icon: CircleHelp },
    ],
  },
] as const;

const MOBILE_SECTION_IDS = MOBILE_SECTIONS.map((section) => section.id);
const CUSTOMER_NAV_STORAGE_KEY = 'intorma-customer-nav-groups';

function isMobileLinkActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

export function Header() {
  const {
    location,
    bootstrap,
    cart,
    updateCartItemQty,
    removeFromCart,
    clearCart,
    favorites,
  } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeMobileSection =
    MOBILE_SECTIONS.find((section) =>
      section.links.some((link) => isMobileLinkActive(location.pathname, link.href)),
    )?.id ?? null;
  const {
    toggle: toggleMobileGroup,
    isCollapsed: isMobileGroupCollapsed,
  } = useCollapsedGroups(CUSTOMER_NAV_STORAGE_KEY, MOBILE_SECTION_IDS, activeMobileSection);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setCartOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const cartDetails = useMemo(
    () =>
      cart.flatMap((item) => {
        const service = bootstrap.services.find((entry) => entry.id === item.serviceId);
        return service ? [{ item, service }] : [];
      }),
    [cart, bootstrap.services],
  );
  // Hitung dari item yang layanannya masih ada; kalau layanan dihapus admin,
  // badge jangan tetap menghitung sisa keranjang yang tak bisa dipesan.
  const totalQty = cartDetails.reduce((sum, entry) => sum + entry.item.qty, 0);
  const firstItem = cartDetails[0];
  const badgeLabel = totalQty > 99 ? '99+' : String(totalQty);
  const customer = getSavedCustomer();

  return (
    <Dialog
      open={mobileOpen}
      onOpenChange={(open) => {
        setMobileOpen(open);
        if (open) setCartOpen(false);
      }}
    >
      <header
        className={cx(
          'no-print sticky top-0 z-50 border-b border-[var(--v2-border-muted)] transition-colors duration-150',
          scrolled ? 'bg-[#080808]/90 backdrop-blur-xl' : 'bg-[#080808]',
        )}
      >
        <div className="shell flex h-12 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                className="comfort-target relative -ml-2 inline-flex size-10 items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] cursor-pointer lg:hidden"
              >
                {mobileOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
            </DialogTrigger>

            <AppLink
              href="/"
              aria-label="in.torma beranda"
              className="relative inline-flex shrink-0 items-center whitespace-nowrap before:absolute before:-inset-y-3 before:inset-x-0 before:content-['']"
            >
              <BrandLogo className="h-5 w-auto md:h-[22px]" />
            </AppLink>
          </div>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-0.5 lg:flex">
            {NAV_LINKS.map((item) => {
              const active =
                location.pathname === item.href || location.pathname.startsWith(item.href + '/');
              return (
                <AppLink
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    /*
                     * `h-9` = 36px, di bawah target 44px. Diukur dengan
                     * hit-test di 1280px: area tangkap hanya 36px untuk
                     * Katalog/Hitung Cetak/Lacak/Ulasan/FAQ.
                     * `before:absolute before:-inset-y-1` menambah 4px atas+bawah
                     * = 44px tanpa menggeser tata letak header sama sekali
                     * (pola sama dengan logo header). Diukur: 44px.
                     */
                    'relative inline-flex h-8 items-center rounded-[6px] px-3 text-[0.8125rem] font-medium transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[\'\']',
                    active
                      ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]',
                  )}
                >
                  {item.label}
                </AppLink>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-0.5">
            {customer?.wa && (
              <InboxButtons
                mode="customer"
                customerWa={customer.wa}
                chatHref="/chat"
                notificationsHref="/notifikasi"
                className="flex"
              />
            )}

            <AppLink
              href="/favorit"
              aria-label={'Buka favorit, ' + favorites.length + ' layanan'}
              className="comfort-target relative hidden size-10 items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] sm:inline-flex"
            >
              <Heart
                aria-hidden="true"
                className={
                  favorites.length > 0
                    ? 'size-[18px] [&_path]:fill-current text-[var(--v2-danger-fg)]'
                    : 'size-[18px]'
                }
              />
              {favorites.length > 0 && (
                <span
                  key={favorites.length}
                  className="badge-pop absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] border-[0.5px] border-[#080808] bg-[var(--v2-bg-accent)] px-1 font-mono text-[9px] font-semibold leading-none tabular-nums text-white"
                >
                  {favorites.length > 99 ? '99+' : favorites.length}
                </span>
              )}
            </AppLink>

            <Popover
              open={cartOpen}
              onOpenChange={(open) => {
                setCartOpen(open);
                if (open) setMobileOpen(false);
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={'Buka keranjang, ' + totalQty + ' item'}
                  className="comfort-target relative inline-flex size-10 items-center justify-center rounded-[6px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] cursor-pointer"
                >
                  <ShoppingBag aria-hidden="true" className="size-[18px]" />
                  {totalQty > 0 && (
                    <span
                      key={totalQty}
                      className="badge-pop absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] border-[0.5px] border-[#080808] bg-[var(--v2-bg-accent)] px-1 font-mono text-[9px] font-semibold leading-none tabular-nums text-white"
                    >
                      {badgeLabel}
                    </span>
                  )}
                </button>
              </PopoverTrigger>

              <PopoverContent
                aria-label="Keranjang belanja"
                align="end"
                sideOffset={12}
                className="z-[70] w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-0 text-[var(--v2-text-base)] shadow-[var(--v2-elevation-floating)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--v2-border-muted)] px-4 py-3">
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--v2-text-base)]">Keranjang</p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                        {cartDetails.length} layanan · {totalQty} item
                      </p>
                    </div>
                    {cartDetails.length > 0 && (
                      <button
                        type="button"
                        onClick={clearCart}
                        className="oc-btn oc-btn-ghost comfort-target h-8 px-2 text-[11px] font-medium"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                        <span>Kosongkan</span>
                      </button>
                    )}
                  </div>

                  {cartDetails.length === 0 ? (
                    <div className="space-y-2.5 px-5 py-8 text-center">
                      <span className="mx-auto flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)]">
                        <ShoppingBag aria-hidden="true" className="size-4" />
                      </span>
                      <p className="text-[13px] font-medium text-[var(--v2-text-base)]">
                        Keranjang masih kosong
                      </p>
                      <p className="mx-auto max-w-[16rem] text-xs leading-relaxed text-[var(--v2-text-muted)]">
                        Tambahkan layanan dari katalog untuk menyusun kebutuhan cetakmu.
                      </p>
                      <AppLink
                        href="/katalog"
                        onClick={() => setCartOpen(false)}
                        className="oc-btn oc-btn-primary h-10 px-3.5 text-xs font-semibold"
                      >
                        <span>Jelajahi katalog</span>
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </AppLink>
                    </div>
                  ) : (
                    <>
                      <ul className="max-h-[min(22rem,55vh)] divide-y divide-[var(--v2-border-muted)] overflow-y-auto">
                        {cartDetails.map(({ item, service }) => (
                          <li key={item.serviceId} className="space-y-2 px-4 py-3">
                            <div className="flex items-start justify-between gap-2">
                              <AppLink
                                href={'/order?layanan=' + service.id + '&qty=' + item.qty}
                                onClick={() => setCartOpen(false)}
                                className="text-[13px] font-medium text-[var(--v2-text-base)] transition-colors hover:text-[var(--v2-text-accent)]"
                              >
                                {service.name}
                              </AppLink>
                              <button
                                type="button"
                                onClick={() => removeFromCart(service.id)}
                                aria-label={'Hapus ' + service.name + ' dari keranjang'}
                                className="comfort-target inline-flex size-7 shrink-0 items-center justify-center rounded-[4px] text-[var(--v2-text-faint)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] cursor-pointer"
                              >
                                <Trash2 aria-hidden="true" className="size-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="inline-flex items-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]">
                                <button
                                  type="button"
                                  onClick={() => updateCartItemQty(service.id, item.qty - 1)}
                                  aria-label={'Kurangi jumlah ' + service.name}
                                  className="comfort-target inline-flex size-7 items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] cursor-pointer"
                                >
                                  <Minus aria-hidden="true" className="size-3" />
                                </button>
                                <span
                                  aria-live="polite"
                                  className="w-7 text-center font-mono text-[11px] tabular-nums text-[var(--v2-text-base)]"
                                >
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateCartItemQty(service.id, item.qty + 1)}
                                  disabled={item.qty >= CART_MAX_QTY}
                                  aria-label={'Tambah jumlah ' + service.name}
                                  className="comfort-target inline-flex size-7 items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus aria-hidden="true" className="size-3" />
                                </button>
                              </div>
                              <span className="font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                                mulai {rupiah(service.price_from)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>

                      {firstItem && (
                        <div className="space-y-2.5 border-t border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] px-4 py-3.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[var(--v2-text-muted)]">Total item</span>
                            <span className="font-mono font-medium tabular-nums text-[var(--v2-text-base)]">
                              {totalQty} item
                            </span>
                          </div>
                          <AppLink
                            href={
                              '/order?layanan=' + firstItem.service.id + '&qty=' + firstItem.item.qty
                            }
                            onClick={() => setCartOpen(false)}
                            className="oc-btn oc-btn-primary h-10 w-full justify-between px-3.5 text-xs font-semibold"
                          >
                            <span>Pesan {firstItem.service.name}</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </AppLink>
                          <p className="text-center text-[10px] leading-relaxed text-[var(--v2-text-faint)]">
                            Harga final dihitung berdasarkan spesifikasi di halaman pesanan.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <AppLink
              href="/order"
              className="oc-btn oc-btn-primary relative ml-1 hidden h-10 px-3.5 text-xs font-semibold before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] sm:inline-flex"
            >
              Mulai pesan
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </AppLink>
          </div>
        </div>

        <DialogContent
          id="navigasi-mobile"
          aria-modal="true"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('a[href]')?.focus();
          }}
          className="fixed inset-x-0 top-12 bottom-0 z-[90] overflow-y-auto overscroll-contain border-t border-[var(--v2-border-muted)] bg-[#080808] p-0 lg:hidden"
        >
          <DialogTitle className="sr-only">Menu navigasi</DialogTitle>
          <DialogDescription className="sr-only">
            Navigasi utama in.torma untuk perangkat seluler.
          </DialogDescription>
          <div className="shell flex min-h-full flex-col py-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
            <nav aria-label="Navigasi seluler" className="space-y-2.5">
              <AppLink
                href="/"
                onClick={() => setMobileOpen(false)}
                aria-current={location.pathname === '/' ? 'page' : undefined}
                className={cx(
                  'relative flex items-center gap-3 rounded-[6px] px-3 py-2.5 text-sm transition-colors before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[\'\']',
                  location.pathname === '/'
                    ? 'bg-[var(--v2-text-base)] font-semibold text-[var(--v2-bg-base)]'
                    : 'font-medium text-[var(--v2-text-base)] hover:bg-[var(--v2-sidebar-hover)]',
                )}
              >
                <Home aria-hidden="true" className="size-[18px] shrink-0" />
                <span>Beranda</span>
              </AppLink>

              <div className="space-y-1.5 border-t border-[var(--v2-border-muted)] pt-2.5">
                {MOBILE_SECTIONS.map((section) => {
                  const SectionIcon = section.icon;
                  const expanded = !isMobileGroupCollapsed(section.id);
                  const panelId = `navigasi-mobile-${section.id}`;
                  const containsActive = section.links.some((link) =>
                    isMobileLinkActive(location.pathname, link.href),
                  );
                  return (
                    <div key={section.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => toggleMobileGroup(section.id)}
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        className="flex w-full items-center gap-3 rounded-[6px] px-2 py-2 text-left text-[13px] font-semibold text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-sidebar-hover)] cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-[4px]"
                          style={{ backgroundColor: section.soft, color: section.color }}
                        >
                          <SectionIcon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{section.label}</span>
                        {!expanded && containsActive ? (
                          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[var(--v2-text-base)]" />
                        ) : null}
                        <ChevronDown
                          aria-hidden="true"
                          className={`size-4 shrink-0 text-[var(--v2-text-faint)] transition-transform duration-200 ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <div id={panelId} hidden={!expanded} className="relative ml-6 space-y-0.5 pl-4">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-2 left-0 top-2 w-px bg-[var(--v2-border-base)]"
                        />
                        {section.links.map((item) => {
                          const Icon = item.icon;
                          const active = isMobileLinkActive(location.pathname, item.href);
                          return (
                            <AppLink
                              key={item.href}
                              href={item.href}
                              onClick={() => setMobileOpen(false)}
                              aria-current={active ? 'page' : undefined}
                              className={`relative flex items-center gap-3 rounded-[6px] px-3 py-2 transition-colors ${
                                active
                                  ? 'border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                                  : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]'
                              }`}
                            >
                              {active && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-4 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--v2-text-base)] ring-2 ring-[#080808]"
                                />
                              )}
                              <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-medium">{item.label}</span>
                                <span className="mt-0.5 block text-[11px] text-[var(--v2-text-muted)]">
                                  {item.hint}
                                </span>
                              </span>
                            </AppLink>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </nav>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <AppLink
                href="/favorit"
                onClick={() => setMobileOpen(false)}
                className="oc-btn oc-btn-neutral h-11 justify-start px-3 text-xs font-medium"
              >
                <Heart
                  aria-hidden="true"
                  className={
                    favorites.length > 0
                      ? 'size-4 [&_path]:fill-current text-[var(--v2-danger-fg)]'
                      : 'size-4'
                  }
                />
                Favorit
                {favorites.length > 0 && (
                  <span className="ml-auto font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                    {favorites.length > 99 ? '99+' : favorites.length}
                  </span>
                )}
              </AppLink>
              <AppLink
                href="/portal"
                onClick={() => setMobileOpen(false)}
                className="oc-btn oc-btn-neutral h-11 justify-start px-3 text-xs font-medium"
              >
                <ShoppingBag aria-hidden="true" className="size-4" />
                Portal klien
              </AppLink>
              {customer?.wa && (
                <AppLink
                  href="/chat"
                  onClick={() => setMobileOpen(false)}
                  className="oc-btn oc-btn-neutral h-11 justify-start px-3 text-xs font-medium"
                >
                  <MessageSquare aria-hidden="true" className="size-4" />
                  Pesan studio
                </AppLink>
              )}
            </div>

            <AppLink
              href="/order"
              onClick={() => setMobileOpen(false)}
              className="oc-btn oc-btn-primary mt-2.5 h-11 w-full text-xs font-semibold"
            >
              Mulai pesan
              <ArrowRight aria-hidden="true" className="size-4" />
            </AppLink>

            <div className="mt-auto flex flex-col gap-3 pt-6">
              <p className="text-xs text-[var(--v2-text-muted)]">
                Butuh bantuan?{' '}
                <a
                  href={waHref(
                    bootstrap.settings.waNumber,
                    'Halo in.torma, saya ingin bertanya tentang layanan desain dan cetak.',
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-underline link-underline-tight font-medium text-[var(--v2-text-base)]"
                >
                  WhatsApp {formatWaDisplay(bootstrap.settings.waNumber)}
                </a>
              </p>
            </div>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              className="sr-only focus:not-sr-only focus:absolute focus:right-4 focus:top-4 focus:z-10 focus:rounded-[6px] focus:border focus:border-[var(--v2-border-base)] focus:bg-[var(--v2-bg-layer-02)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium"
            >
              Tutup menu
            </button>
          </DialogClose>
        </DialogContent>
      </header>
    </Dialog>
  );
}
