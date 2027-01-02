'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, BarChart3, Boxes, Calculator, CalendarDays, CheckSquare, ClipboardList, Clock, CreditCard, Crown, FileSpreadsheet, LayoutGrid, LogOut, MessageCircle, MessageSquare, Package, Palette, Percent, QrCode, Search, ServerCog, Settings2, Shirt, Star, Store, Tag, Truck, Users } from '../../src/components/ui/d2-icons';
import { NextCommandPalette } from './NextCommandPalette';
import { CrownRosette } from '../../src/components/ui/CrownRosette';

export const NEXT_ADMIN_TOKEN_KEY = 'intorma-admin-token';

export function getNextAdminToken(): string {
  try {
    return window.sessionStorage.getItem(NEXT_ADMIN_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function clearNextAdminToken(): void {
  try {
    window.sessionStorage.removeItem(NEXT_ADMIN_TOKEN_KEY);
  } catch {
    // storage blocked
  }
}

const ADMIN_LINKS = [
  { href: '/admin/owner', label: 'Ruang Pemilik', Icon: Crown },
  { href: '/admin/engine', label: 'High Engine System', Icon: ServerCog },
  { href: '/admin/autopilot', label: 'Autopilot v2', Icon: Crown },
  { href: '/admin/milestone-200', label: 'Wave 200 Hub', Icon: Crown },
  { href: '/admin', label: 'Pesanan', Icon: ClipboardList },
  { href: '/admin/pembayaran', label: 'Pembayaran', Icon: CreditCard },
  { href: '/admin/kasir', label: 'Tutup Kasir & QC', Icon: CheckSquare },
  { href: '/admin/pelanggan', label: 'Pelanggan', Icon: Users },
  { href: '/admin/pesan', label: 'Pesan', Icon: MessageSquare },
  { href: '/admin/wa-inbox', label: 'WA GoWA Live', Icon: MessageCircle },
  { href: '/admin/wa-broadcast', label: 'Broadcast WA', Icon: MessageCircle },
  { href: '/admin/wa-parser', label: 'Parser Order WA', Icon: ClipboardList },
  { href: '/admin/studio', label: 'Studio & SPK', Icon: Palette },
  { href: '/admin/deadline', label: 'Radar Deadline', Icon: Clock },
  { href: '/admin/template-wa', label: 'Template WA', Icon: MessageCircle },
  { href: '/admin/lapangan', label: 'Tim Lapangan', Icon: Truck },
  { href: '/admin/batch', label: 'Batch Jersey', Icon: Shirt },
  { href: '/admin/konversi', label: 'Konversi Data', Icon: FileSpreadsheet },
  { href: '/admin/qr', label: 'QR & Barcode', Icon: QrCode },
  { href: '/admin/kalkulator-teknis', label: 'Kalkulator Teknis', Icon: Calculator },
  { href: '/admin/desain', label: 'Alat Desainer', Icon: Palette },
  { href: '/admin/hpp', label: 'Kalkulator HPP', Icon: Percent },
  { href: '/admin/grosir', label: 'Kalkulator Grosir', Icon: Tag },
  { href: '/admin/kertas', label: 'Offset & Merch', Icon: Package },
  { href: '/admin/sablon-uv', label: 'Sablon, DTF & UV', Icon: Shirt },
  { href: '/admin/katalog-cetak', label: 'Produk & Pajak', Icon: FileSpreadsheet },
  { href: '/admin/signage-pro', label: 'Signage Pro', Icon: Boxes },
  { href: '/admin/imposisi', label: 'Imposisi & Roll', Icon: LayoutGrid },
  { href: '/admin/plotter', label: 'Plotter & ICC', Icon: Settings2 },
  { href: '/admin/shift', label: 'Checklist Shift', Icon: CheckSquare },
  { href: '/admin/inventaris', label: 'Inventaris', Icon: Boxes },
  { href: '/admin/vendor', label: 'Vendor & PO', Icon: Store },
  { href: '/admin/layanan', label: 'Layanan', Icon: Package },
  { href: '/admin/promo', label: 'Promo', Icon: Tag },
  { href: '/admin/ulasan', label: 'Ulasan', Icon: Star },
  { href: '/admin/analitik', label: 'Analitik', Icon: BarChart3 },
  { href: '/admin/target', label: 'Target BEP', Icon: Crown },
  { href: '/admin/mesin', label: 'Biaya Mesin', Icon: Calculator },
  { href: '/admin/keuangan', label: 'Keuangan & Stok', Icon: BarChart3 },
  { href: '/admin/kalender', label: 'Kalender', Icon: CalendarDays },
  { href: '/admin/integrations', label: 'Integrasi & API', Icon: Settings2 },
  { href: '/admin/sistem', label: 'Sistem & Audit', Icon: ServerCog },
  { href: '/admin/insiden', label: 'Insiden & Masalah', Icon: Activity },
  { href: '/admin/hr', label: 'HR & Payroll', Icon: Users },
  { href: '/admin/aset-training', label: 'Kas, Aset & Training', Icon: Boxes },
  { href: '/admin/rules-spk', label: 'Multi-SPK & Rules', Icon: LayoutGrid },
  { href: '/admin/penagihan', label: 'Piutang & Tagihan', Icon: CreditCard },
  { href: '/admin/pengaturan', label: 'Pengaturan', Icon: Settings2 },
  { href: '/admin/pengaturan/control-center', label: 'Control Center', Icon: Crown },
] as const;

export function NextAdminShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [actor, setActor] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [checking, setChecking] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [navFilter, setNavFilter] = useState('');

  const filteredLinks = navFilter.trim()
    ? ADMIN_LINKS.filter((item) => item.label.toLowerCase().includes(navFilter.trim().toLowerCase()))
    : ADMIN_LINKS;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const token = getNextAdminToken();
    if (!token) {
      router.replace('/admin/login');
      return;
    }
    let alive = true;
    fetch('/api/admin/me', { headers: { authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!alive) return;
        if (!res.ok) {
          clearNextAdminToken();
          router.replace('/admin/login');
          return;
        }
        const json = (await res.json()) as { actor: string; roles: string[] };
        setActor(json.actor);
        setRoles(json.roles ?? []);
        fetch('/api/notifications/unread', { headers: { authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : null))
          .then((u: { total?: number } | null) => {
            if (alive && u && typeof u.total === 'number') setUnreadTotal(u.total);
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (alive) router.replace('/admin/login');
      })
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [router]);

  const handleLogout = async () => {
    const token = getNextAdminToken();
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    clearNextAdminToken();
    router.replace('/admin/login');
  };

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--v2-bg-base)] text-sm text-[var(--v2-text-muted)]">
        Memeriksa sesi admin…
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#080808] text-[var(--v2-text-base)] md:p-2">
      <header className="sticky top-0 z-30 border-b border-[var(--v2-border-muted)] bg-[#080808]/95 backdrop-blur-xl md:rounded-t-[6px]">
        <div className="shell flex h-12 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
              <img
                src="/icon.svg"
                alt="in.torma"
                width={300}
                height={300}
                className="block size-7 select-none object-contain sm:hidden"
                draggable={false}
              />
              <img
                src="/int.svg"
                alt="in.torma"
                width={11811}
                height={2545}
                className="hidden h-5 w-auto select-none object-contain sm:block"
                draggable={false}
              />
            </Link>
            <span className="truncate text-xs text-[var(--v2-text-muted)]">/ {title}</span>
          </div>

          <div className="flex items-center gap-2 text-xs sm:gap-3">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-button-neutral)] px-2.5 text-xs text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cari cepat…</span>
              <kbd className="hidden rounded border border-[var(--v2-border-base)] px-1 py-0.5 font-mono text-[9px] text-[var(--v2-text-muted)] md:inline">
                Ctrl K
              </kbd>
            </button>
            <span className="relative hidden items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2.5 py-1 font-mono text-[11px] text-[var(--v2-text-muted)] lg:inline-flex">
              {(roles.includes('OWNER') || roles.includes('ADMIN')) && (
                <CrownRosette className="pointer-events-none absolute -left-1.5 -top-1.5 size-[18px]" />
              )}
              {actor} · {roles.join(', ')}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-3 text-xs font-medium hover:bg-[var(--v2-sidebar-hover)] cursor-pointer"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <div className="shell grid gap-6 py-6 md:grid-cols-[220px_1fr]">
        <aside className="flex min-w-0 flex-col gap-2">
          <div className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" aria-hidden="true" />
            <input
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder="Filter menu…"
              aria-label="Filter menu admin"
              className="oc-input min-h-9 pl-8 pr-2.5 text-xs"
            />
          </div>
          <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Menu admin">
          {filteredLinks.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-[4px] px-3 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                    : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {href === '/admin/pesan' && unreadTotal > 0 && (
                  <span
                    className={`inline-flex min-w-5 items-center justify-center rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                      active
                        ? 'bg-black/15 text-[var(--v2-text-inverse)]'
                        : 'bg-[var(--v2-bg-accent)] text-white'
                    }`}
                  >
                    {unreadTotal > 99 ? '99+' : unreadTotal}
                  </span>
                )}
              </Link>
            );
          })}
          </nav>
        </aside>

        <main className="min-w-0 space-y-6">
          <div className="min-w-0 space-y-6 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[#111111] p-4 sm:p-6">
            {children}
          </div>
        </main>
      </div>
      <NextCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
