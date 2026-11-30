"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOverlayRegistration } from "@/hooks/useOverlayRegistration";
import {
  AtSign,
  Calculator,
  FolderOpen,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  PenLine,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { logoutCustomer } from "@/app/actions";
import { InstallNavButton } from "@/components/PWA";
import { ComfortToggle } from "@/components/ComfortToggle";
import { WhatsAppIcon, WhatsAppLink } from "@/components/WhatsApp";

type NavLink = { href: string; label: string; icon: LucideIcon };

const MENU_ID = "site-nav-menu";

const EXPLORE: NavLink[] = [
  { href: "/katalog", label: "Katalog", icon: LayoutGrid },
  { href: "/kalkulator", label: "Hitung cetak", icon: Calculator },
  { href: "/order", label: "Pesan", icon: PenLine },
  { href: "/lacak", label: "Lacak pesanan", icon: Search },
];

/**
 * Satu menu untuk semua lebar layar. Tautan utama tetap terlihat di header
 * desktop; menu ini memuat tujuan sekunder tanpa menumpuk sepuluh item.
 */
export function MobileNav({ loggedIn, isAdmin = false }: { loggedIn: boolean; isAdmin?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  useOverlayRegistration("site-nav", open, closeMenu);

  useEffect(() => {
    if (!open) return;
    const focusable = () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    const frame = requestAnimationFrame(() => focusable()[0]?.focus());
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const accountLinks: NavLink[] = loggedIn
    ? [
        { href: "/portal", label: "Portal pelanggan", icon: UserRound },
        { href: "/portal/files", label: "File saya", icon: FolderOpen },
      ]
    : [{ href: "/masuk", label: "Masuk", icon: LogIn }];

  const rowClass =
    "flex min-h-12 items-center gap-3 rounded-[var(--radius-sharp)] px-3 text-sm text-[var(--text-2)] transition-colors hover:bg-white/[0.04] hover:text-[var(--text)]";

  const renderLink = ({ href, label, icon: Icon }: NavLink) => {
    const active = pathname === href || pathname?.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        onClick={closeMenu}
        aria-current={active ? "page" : undefined}
        className={`${rowClass} ${active ? "bg-white/[0.05] text-ink" : ""}`}
      >
        <Icon
          aria-hidden
          className={`size-4 shrink-0 ${active ? "text-accent" : "text-[var(--text-3)]"}`}
          strokeWidth={1.8}
        />
        {label}
      </Link>
    );
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={open ? "Tutup menu" : "Buka menu"}
        aria-expanded={open}
        aria-controls={MENU_ID}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-sharp)] border px-3 text-sm font-medium transition-colors ${
          open
            ? "border-[var(--border-2)] bg-[var(--panel-2)] text-[var(--text)]"
            : "border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--panel)] hover:text-[var(--text)]"
        }`}
      >
        {open ? <X aria-hidden className="size-4" /> : <Menu aria-hidden className="size-4" />}
        <span className="hidden lg:inline">Menu</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={MENU_ID}
          aria-label="Menu navigasi"
          className="absolute right-0 top-14 z-50 max-h-[70dvh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[var(--radius-sharp)] border border-[var(--border-2)] bg-[var(--panel)] p-2 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)]"
        >
          <nav aria-label="Navigasi situs" className="grid">
            <p className="eyebrow px-3 py-2">Jelajahi</p>
            {EXPLORE.map(renderLink)}

            <p className="eyebrow mt-2 border-t border-[var(--border)] px-3 pb-2 pt-3">Akun</p>
            {accountLinks.map(renderLink)}

            <p className="eyebrow mt-2 border-t border-[var(--border)] px-3 pb-2 pt-3">Tampilan</p>
            <ComfortToggle className={rowClass} />

            <p className="eyebrow mt-2 border-t border-[var(--border)] px-3 pb-2 pt-3">Bantuan</p>
            <WhatsAppLink
              text="Halo in.torma, saya mau tanya soal layanan desain dan cetak."
              onClick={closeMenu}
              className={rowClass}
            >
              <WhatsAppIcon aria-hidden className="size-4 shrink-0 text-[var(--text-3)]" />
              WhatsApp
            </WhatsAppLink>
            {renderLink({ href: "/contact", label: "Kontak", icon: AtSign })}
            <InstallNavButton
              className={rowClass}
              iconClassName="size-4 shrink-0 text-accent"
              label="Install aplikasi"
              onOpen={closeMenu}
            />

            {isAdmin ? (
              <>
                <p className="eyebrow mt-2 border-t border-[var(--border)] px-3 pb-2 pt-3">Admin</p>
                {renderLink({ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard })}
              </>
            ) : null}

            {loggedIn && (
              <form action={logoutCustomer} className="mt-1 border-t border-[var(--border)] pt-1">
                <button className={`${rowClass} w-full text-left`}>
                  <LogOut aria-hidden className="size-4 shrink-0 text-[var(--text-3)]" strokeWidth={1.8} />
                  Keluar
                </button>
              </form>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
