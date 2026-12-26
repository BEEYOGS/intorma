import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Boxes,
  ChevronDown,
  ClipboardList,
  Crown,
  ExternalLink,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PenTool,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  Wallet,
  X,
  Zap,
} from '../ui/d2-icons';
import { InboxButtons } from './InboxButtons';
import { AppLink, useApp } from '../../lib/router';
import { api, getAdminToken, setAdminToken } from '../../lib/api';
import { BrandLogo } from '../ui/BrandLogo';
import {
  ADMIN_NAV,
  ADMIN_NAV_GROUPS,
  ADMIN_NAV_GROUP_META,
  ADMIN_PRIMARY_NAV_KEYS,
  type AdminNavGroup,
  type AdminNavItem,
  type AdminNavKey,
} from './admin-nav';
import { CommandPalette } from './CommandPalette';
import { canAccessNavKey, getEffectiveWorkspaceRole, setActiveWorkspaceRole, setServerWorkspaceRoles } from '../../lib/workspace-session';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type RoleKey } from '../../lib/rbac';
import { useCollapsedGroups } from '../../lib/use-collapsed-groups';

/**
 * Ikon per peran workspace menggantikan lencana teks "Owner / Pemilik" dkk.
 *
 * Ikon dipilih agar tetap terbaca di ruang sempit sidebar: mahkota untuk
 * pemilik, perisai untuk admin, pena untuk desainer, printer untuk produksi,
 * dan kotak untuk stok/QC. Nama peran tetap tersedia lewat `title` dan
 * `aria-label` supaya tidak bergantung pada ikon saja.
 */
const ROLE_ICONS: Record<RoleKey, React.ComponentType<{ className?: string }>> = {
  OWNER: Crown,
  ADMIN: ShieldCheck,
  DESIGNER: PenTool,
  PRODUCTION: Printer,
  INVENTORY_QC: Boxes,
  FIELD_TEAM: Truck,
};

const ADMIN_NAV_STORAGE_KEY = 'intorma-admin-nav-groups';

/**
 * Baris judul grup yang bisa dilipat (gaya "Anda / Subscription / Lainnya"
 * di sidebar YouTube): ikon berwarna + nama grup + chevron.
 */
function NavGroupHeader({
  group,
  expanded,
  containsActive,
  onToggle,
  panelId,
}: {
  group: AdminNavGroup;
  expanded: boolean;
  containsActive: boolean;
  onToggle: () => void;
  panelId: string;
}) {
  const meta = ADMIN_NAV_GROUP_META[group];
  const GroupIcon = meta.icon;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={panelId}
      className="relative flex w-full items-center gap-3 rounded-full px-2.5 py-2 text-left text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: meta.soft, color: meta.color }}
      >
        <GroupIcon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate">{group}</span>
      {!expanded && containsActive ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
      ) : null}
      <ChevronDown
        aria-hidden="true"
        className={`size-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
          expanded ? 'rotate-180' : ''
        }`}
      />
    </button>
  );
}

function AdminNavGroupSection({
  group,
  active,
  workspaceRole,
  collapsed,
  onToggle,
  onNavigate,
  showDivider,
}: {
  group: AdminNavGroup;
  active: AdminNavKey;
  workspaceRole: RoleKey;
  collapsed: boolean;
  onToggle: () => void;
  onNavigate: () => void;
  showDivider: boolean;
}) {
  const items = ADMIN_NAV.filter((item) => {
    if (item.group !== group) return false;
    if ((ADMIN_PRIMARY_NAV_KEYS as readonly string[]).includes(item.key)) return false;
    return canAccessNavKey(workspaceRole, item.key);
  });
  if (items.length === 0) return null;
  const panelId = `admin-nav-group-${group.toLowerCase()}`;
  const expanded = !collapsed;
  return (
    <div className={`space-y-1 ${showDivider ? 'border-t border-[var(--border)] pt-2' : ''}`}>
      <NavGroupHeader
        group={group}
        expanded={expanded}
        containsActive={items.some((item) => item.key === active)}
        onToggle={onToggle}
        panelId={panelId}
      />
      <div id={panelId} hidden={!expanded} className="relative ml-5 space-y-1 pl-4">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-0 top-1 w-px bg-[var(--border)]"
        />
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === active;
          return (
            <AppLink
              key={item.key}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center gap-2.5 rounded-full px-3 py-2 text-[13px] transition-colors whitespace-nowrap before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] ${
                isActive
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-on-soft)]'
                  : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -left-4 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-subtle)]"
                />
              )}
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </AppLink>
          );
        })}
      </div>
    </div>
  );
}

export type { AdminNavKey } from './admin-nav';

export function AdminShell({
  active,
  title,
  actions,
  children,
}: {
  active: AdminNavKey;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { navigate, theme, toggleTheme } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const workspaceRole = getEffectiveWorkspaceRole();

  const activeGroup = ADMIN_NAV.find((item) => item.key === active)?.group ?? null;
  const { toggle: toggleGroup, isCollapsed } = useCollapsedGroups(
    ADMIN_NAV_STORAGE_KEY,
    ADMIN_NAV_GROUPS,
    activeGroup,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) return;
    try {
      if (window.localStorage.getItem('intorma-admin-roles')) return;
    } catch {
      return;
    }
    api.adminMe().then((me) => {
      if (Array.isArray(me.roles) && me.roles.length > 0) {
        setServerWorkspaceRoles(me.roles);
      }
    }).catch(() => {});
  }, []);

  const handleLogout = async () => {
    try {
      await api.adminLogout();
    } catch {}
    setServerWorkspaceRoles(null);
    setActiveWorkspaceRole(null);
    setAdminToken(null);
    navigate('/admin/login');
  };

  /*
   * Tombol "Menu" di navigasi bawah admin mewakili semua halaman yang TIDAK
   * punya tautan langsung di 4 tab bawah (Pesanan, Bayar, Stok, Pesan).
   * Dulu daftar putih ini tidak memuat `stiker`/`tools`/dst. sehingga di
   * /admin/stiker tidak ada tab bawah yang aktif. Sekarang diturunkan dari
   * empat tab bawah: apa pun selainnya = Menu.
   */
  const menuActive = !['orders', 'payments', 'inventory', 'messages'].includes(active);

  /* Empat halaman operasional harian selalu tampil di puncak sidebar. */
  const primaryItems = ADMIN_PRIMARY_NAV_KEYS
    .map((key) => ADMIN_NAV.find((item) => item.key === key))
    .filter((item): item is AdminNavItem =>
      Boolean(item) && canAccessNavKey(workspaceRole, item!.key),
    );

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-2 pr-12 lg:pr-2 pt-3 pb-3">
        <AppLink href="/admin" aria-label="in.torma admin console" className="relative inline-flex items-center before:absolute before:inset-x-0 before:-inset-y-3 before:content-['']">
          <BrandLogo className="h-5 w-auto" />
        </AppLink>
        <AppLink
          href="/workspace"
          onClick={() => setSidebarOpen(false)}
          className="relative inline-flex size-8 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] text-[var(--on-accent)] shadow-[var(--shadow-brand)] before:absolute before:-inset-1.5 before:content-[''] hover:opacity-90"
          title={`Ganti workspace (sekarang: ${ROLE_LABELS[workspaceRole]})`}
          aria-label={`Ganti workspace, sekarang ${ROLE_LABELS[workspaceRole]} — ${ROLE_DESCRIPTIONS[workspaceRole]}`}
        >
          {(() => {
            const RoleIcon = ROLE_ICONS[workspaceRole];
            return <RoleIcon className="size-4" />;
          })()}
          {/* Titik status biru seperti avatar kanal dengan live dot di YouTube. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[var(--bg-subtle)] bg-[var(--info)]"
          />
        </AppLink>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-2 pb-3">
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setPaletteOpen(true);
          }}
          aria-label="Cari halaman atau alat admin"
          className="relative flex w-full items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left text-[13px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Cari halaman atau alat</span>
          <kbd className="hidden shrink-0 rounded-full border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] leading-none sm:inline-block">
            Ctrl K
          </kbd>
        </button>

        <nav aria-label="Navigasi admin" className="space-y-3">
          {primaryItems.length > 0 && (
            <div className="space-y-1">
              {primaryItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.key === active;
                return (
                  <AppLink
                    key={item.key}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex items-center gap-3 rounded-full px-3 py-2.5 text-sm transition-colors whitespace-nowrap before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] ${
                      isActive
                        ? 'bg-[var(--text-primary)] font-semibold text-[var(--bg)] shadow-[var(--shadow-soft)]'
                        : 'font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-[18px] shrink-0"
                      strokeWidth={isActive ? 2.25 : 1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </AppLink>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            {ADMIN_NAV_GROUPS.map((group, groupIndex) => (
              <AdminNavGroupSection
                key={group}
                group={group}
                active={active}
                workspaceRole={workspaceRole}
                collapsed={isCollapsed(group)}
                onToggle={() => toggleGroup(group)}
                onNavigate={() => setSidebarOpen(false)}
                showDivider={groupIndex > 0}
              />
            ))}
          </div>
        </nav>
      </div>

      <div className="space-y-1 border-t border-[var(--border)] p-2">
        <button
          type="button"
          onClick={toggleTheme}
          className="relative flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          {theme === 'dark' ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
          <span>{theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}</span>
        </button>
        <AppLink
          href="/"
          className="relative flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <ExternalLink aria-hidden="true" className="size-4" />
          <span>Lihat Toko</span>
        </AppLink>
        <button
          type="button"
          onClick={handleLogout}
          className="relative flex w-full items-center gap-3 rounded-full px-3 py-2 text-sm text-[var(--danger-fg)] transition-colors hover:bg-[var(--danger)]/10 cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <LogOut aria-hidden="true" className="size-4" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[var(--bg)] dark:bg-[#050506] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar */}
      <aside className="relative hidden lg:block w-60 shrink-0 border-r border-[var(--border)] dark:border-white/[0.07] bg-[var(--bg-subtle)] dark:bg-[#0a0a0d] sticky top-0 h-dvh overflow-hidden">
        {navContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[90] flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[var(--bg-subtle)] border-r border-[var(--border)] h-full overflow-hidden">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu admin"
              className="comfort-target absolute right-3 top-3 z-10 inline-flex size-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] before:absolute before:-inset-2 before:content-['']"
            >
              <X className="size-7" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-[var(--border)] dark:border-white/[0.07] bg-[var(--bg)]/85 dark:bg-[#08080b]/90 px-3 py-2 backdrop-blur-xl sm:h-14 sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi admin"
              className="comfort-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-primary)] before:absolute before:-inset-1 before:content-[''] lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--text-muted)] hidden sm:inline">Admin</span>
              <span className="text-[var(--text-muted)] hidden sm:inline">/</span>
              <h1 className="font-semibold truncate text-[var(--text-primary)]">{title}</h1>
            </div>
          </div>

          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {canAccessNavKey(workspaceRole, 'studio-desainer') && (
              <AppLink
                href="/admin/studio-desainer"
                aria-label="Buka Studio Desainer"
                className="comfort-target relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md rounded-bl-none border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-[var(--accent-on-soft)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--on-accent)] before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']"
              >
                <Sparkles aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="hidden md:inline">Studio Desainer</span>
              </AppLink>
            )}
            {canAccessNavKey(workspaceRole, 'core-engine') && (
              <AppLink
                href="/admin/core-engine"
                aria-label="Buka Core Engine"
                className="comfort-target relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md rounded-bl-none border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)] before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']"
              >
                <Zap aria-hidden="true" className="size-3.5 shrink-0 text-[var(--accent)]" />
                <span className="hidden xl:inline">Core Engine</span>
              </AppLink>
            )}
            <InboxButtons
              mode="admin"
              chatHref="/admin/pesan"
              notificationsHref="/admin/notifikasi"
              className="-mr-1"
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Cari halaman atau alat admin"
              className="comfort-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] before:absolute before:-inset-1 before:content-[''] sm:hidden cursor-pointer"
            >
              <Search aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Cari perintah admin (Ctrl K)"
              className="hidden h-8 items-center gap-2 rounded-md rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg)] dark:bg-white/[0.03] px-2.5 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] sm:inline-flex cursor-pointer before:absolute before:inset-y-[-6px] before:inset-x-0 before:content-[''] relative"
            >
              <Search aria-hidden="true" className="size-3.5" />
              <span className="hidden md:inline">Cari</span>
              <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono text-[10px] leading-none">
                Ctrl K
              </kbd>
            </button>
            {actions}
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 lg:pb-8 sm:px-6 lg:px-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Persistent Mobile Bottom Navigation Bar for Admin Console */}
      {typeof document !== 'undefined'
        ? createPortal(
            <nav
              aria-label="Navigasi bawah admin seluler"
              data-testid="admin-mobile-bottom-nav"
              className="no-print fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-xl"
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <div className="mx-auto grid h-[56px] max-w-lg grid-cols-5 items-stretch">
                {(
                  [
                    { key: 'orders', href: '/admin', label: 'Pesanan', icon: ClipboardList },
                    { key: 'payments', href: '/admin/pembayaran', label: 'Bayar', icon: Wallet },
                    { key: 'inventory', href: '/admin/inventaris', label: 'Stok', icon: Boxes },
                    { key: 'messages', href: '/admin/pesan', label: 'Pesan', icon: MessageSquare },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const isActive = item.key === active;
                  return (
                    <AppLink
                      key={item.key}
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--accent-on-soft)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={
                          isActive
                            ? 'inline-flex size-7 items-center justify-center rounded-full bg-[var(--accent-soft)]'
                            : 'inline-flex size-7 items-center justify-center rounded-full'
                        }
                      >
                        <Icon
                          aria-hidden="true"
                          className="size-[19px] shrink-0"
                          strokeWidth={isActive ? 2.2 : 1.75}
                        />
                      </span>
                      <span
                        className={`whitespace-nowrap text-[11px] leading-none tracking-tight ${
                          isActive ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </AppLink>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Menu admin lainnya"
                  className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors duration-150 cursor-pointer ${
                    menuActive
                      ? 'text-[var(--accent-on-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={
                      menuActive
                        ? 'inline-flex size-7 items-center justify-center rounded-full bg-[var(--accent-soft)]'
                        : 'inline-flex size-7 items-center justify-center rounded-full'
                    }
                  >
                    <Menu aria-hidden="true" className="size-[19px] shrink-0" strokeWidth={1.85} />
                  </span>
                  <span className="whitespace-nowrap text-[11px] font-medium leading-none tracking-tight">
                    Menu
                  </span>
                </button>
              </div>
            </nav>,
            document.body,
          )
        : null}

      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
