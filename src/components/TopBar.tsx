import Link from "next/link";
import { Calculator, LayoutGrid, LogIn, PenLine, Search } from "lucide-react";
import { MobileNav } from "@/components/MobileNav";
import { ComfortToggle } from "@/components/ComfortToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getCustomer } from "@/lib/customer-auth";

/**
 * Empat tujuan utama tetap terlihat di desktop; sisanya masuk satu menu grup.
 * Di mobile, header hanya logo + aksi masuk + menu karena bottom nav sudah
 * memegang empat tujuan yang sama.
 */
export async function TopBar({ isAdmin = false }: { isAdmin?: boolean }) {
  const customer = await getCustomer();
  const linkClass =
    "inline-flex min-h-12 items-center gap-1.5 px-2.5 py-1.5 text-sm text-[var(--text-2)] transition-colors rounded-[var(--radius-sharp)] hover:bg-[var(--panel)] hover:text-[var(--text)] lg:px-3";
  const iconClass = "size-3.5 shrink-0 opacity-70";

  return (
    <header data-mobile-chrome className="topbar sticky top-0 z-50 bg-[var(--bg)]/80 backdrop-blur-sm">
      <Link href="/" className="flex items-center gap-2" aria-label="in.torma, beranda">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/int.svg" alt="in.torma" className="h-6 w-auto" />
      </Link>
      <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
        <Link href="/katalog" className={linkClass}>
          <LayoutGrid aria-hidden className={iconClass} /> Katalog
        </Link>
        <Link href="/kalkulator" className={linkClass}>
          <Calculator aria-hidden className={iconClass} /> Hitung cetak
        </Link>
        <Link href="/order" className={linkClass}>
          <PenLine aria-hidden className={iconClass} /> Pesan
        </Link>
        <Link href="/lacak" className={linkClass}>
          <Search aria-hidden className={iconClass} /> Lacak
        </Link>
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="hidden items-center md:inline-flex">
          <ThemeToggle compact className="text-[var(--text-2)]" />
          <ComfortToggle compact className="text-[var(--text-2)]" />
        </span>
        {customer ? null : (
          <Link href="/masuk" className="btn btn-ghost !h-12 !px-3 text-xs">
            <LogIn aria-hidden className="size-3.5" /> Masuk
          </Link>
        )}
        <MobileNav loggedIn={Boolean(customer)} isAdmin={isAdmin} />
      </div>
    </header>
  );
}
