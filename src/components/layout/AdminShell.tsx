import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Crown,
  ExternalLink,
  LogOut,
  Menu,
  MessageSquare,
  PenTool,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Wallet,
  X,
  Zap,
} from '../ui/d2-icons';
import { InboxButtons } from './InboxButtons';
import { AppLink, useApp } from '../../lib/router';
import { api, getAdminToken, setAdminToken } from '../../lib/api';
import { BrandLogo } from '../ui/BrandLogo';
import { CrownRosette } from '../ui/CrownRosette';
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
const ADMIN_SIDEBAR_COLLAPSED_KEY = 'intorma-admin-sidebar-collapsed';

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
      className="relative flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm font-semibold text-[var(--v2-text-base)] transition-colors hover:bg-[var(--v2-sidebar-hover)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-[4px]"
        style={{ backgroundColor: meta.soft, color: meta.color }}
      >
        <GroupIcon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate">{group}</span>
      {!expanded && containsActive ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[var(--v2-bg-accent)]" />
      ) : null}
      <ChevronDown
        aria-hidden="true"
        className={`size-4 shrink-0 text-[var(--v2-text-muted)] transition-transform duration-200 ${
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
    <div className={`space-y-1 ${showDivider ? 'border-t border-[var(--v2-border-base)] pt-2' : ''}`}>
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
          className="pointer-events-none absolute bottom-1 left-0 top-1 w-px bg-[var(--v2-border-base)]"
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
              className={`relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] transition-colors whitespace-nowrap before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] ${
                isActive
                  ? 'bg-[var(--v2-bg-layer-02)] font-semibold text-[var(--v2-text-base)]'
                  : 'font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -left-4 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--v2-bg-accent)] ring-2 ring-[var(--v2-bg-deep)]"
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
  fullBleed = false,
  children,
}: {
  active: AdminNavKey;
  title: string;
  actions?: React.ReactNode;
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const { navigate } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(ADMIN_SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ADMIN_SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);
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
          className="relative inline-flex size-8 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] shadow-[var(--v2-elevation-button-contrast)] before:absolute before:-inset-1.5 before:content-[''] hover:opacity-90"
          title={`Ganti workspace (sekarang: ${ROLE_LABELS[workspaceRole]})`}
          aria-label={`Ganti workspace, sekarang ${ROLE_LABELS[workspaceRole]} — ${ROLE_DESCRIPTIONS[workspaceRole]}`}
        >
          {(() => {
            const RoleIcon = ROLE_ICONS[workspaceRole];
            return <RoleIcon className="size-4" />;
          })()}
          {/* Lencana rosette mahkota emas khas konsol Owner/Admin (v2). */}
          <CrownRosette className="pointer-events-none absolute -left-1.5 -top-1.5 size-[18px]" />
          {/* Titik status biru seperti avatar kanal dengan live dot di YouTube. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[var(--v2-bg-deep)] bg-[var(--v2-info-fg)]"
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
          className="relative flex w-full items-center gap-2.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-left text-[13px] text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Cari…</span>
          <kbd className="hidden shrink-0 rounded-sm border border-[var(--v2-border-base)] px-1.5 py-0.5 font-mono text-[10px] leading-none sm:inline-block">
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
                    className={`relative flex items-center gap-3 rounded-[6px] border-[0.5px] px-3 py-2 text-sm transition-colors whitespace-nowrap before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] ${
                      isActive
                        ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] font-semibold text-[var(--v2-text-base)]'
                        : 'border-transparent font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]'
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

      <div className="space-y-1 border-t border-[var(--v2-border-base)] p-2">
        <AppLink
          href="/"
          className="relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <ExternalLink aria-hidden="true" className="size-4" />
          <span>Lihat Toko</span>
        </AppLink>
        <button
          type="button"
          onClick={handleLogout}
          className="relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--v2-danger-fg)] transition-colors hover:bg-[var(--v2-danger-bg)] cursor-pointer before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        >
          <LogOut aria-hidden="true" className="size-4" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  const railContent = (
    <div className="flex h-full flex-col items-center gap-2 py-3">
      <AppLink
        href="/admin"
        title="in.torma admin console"
        aria-label="in.torma admin console"
        className="inline-flex size-7 items-center justify-center rounded-[4px] hover:bg-[var(--v2-sidebar-hover)]"
      >
        <img
          src="/icon.svg"
          alt="in.torma"
          width={300}
          height={300}
          className="block size-5 select-none object-contain"
          draggable={false}
        />
      </AppLink>
      <button
        type="button"
        onClick={toggleSidebarCollapsed}
        title="Perluas sidebar"
        aria-label="Perluas sidebar admin"
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
      >
        <ChevronRight aria-hidden="true" className="size-3.5" />
      </button>
      <AppLink
        href="/workspace"
        title={`Ganti workspace (${ROLE_LABELS[workspaceRole]})`}
        aria-label={`Ganti workspace, sekarang ${ROLE_LABELS[workspaceRole]}`}
        className="relative mt-1 inline-flex size-6 items-center justify-center rounded-full bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] hover:opacity-90"
      >
        {(() => {
          const RoleIcon = ROLE_ICONS[workspaceRole];
          return <RoleIcon className="size-3" />;
        })()}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-0.5 -right-0.5 size-2 rounded-full border border-[#080808] bg-[var(--v2-info-fg)]"
        />
      </AppLink>
      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        title="Cari cepat (Ctrl K)"
        aria-label="Cari halaman atau alat admin"
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
      >
        <Search aria-hidden="true" className="size-3.5" />
      </button>
      <nav aria-label="Navigasi ringkas admin" className="mt-1 flex flex-1 flex-col items-center gap-1 overflow-y-auto">
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === active;
          return (
            <AppLink
              key={item.key}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`inline-flex size-7 items-center justify-center rounded-[4px] transition-colors ${
                isActive
                  ? 'bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                  : 'text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              <Icon aria-hidden="true" className="size-3.5" />
            </AppLink>
          );
        })}
      </nav>
      <div className="flex flex-col items-center gap-1 border-t border-[var(--v2-border-muted)] pt-2">
        <AppLink
          href="/"
          title="Lihat Toko"
          aria-label="Lihat Toko"
          className="inline-flex size-7 items-center justify-center rounded-[4px] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)]"
        >
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </AppLink>
        <button
          type="button"
          onClick={handleLogout}
          title="Keluar"
          aria-label="Keluar dari konsol admin"
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-[var(--v2-danger-fg)] transition-colors hover:bg-[var(--v2-danger-bg)]"
        >
          <LogOut aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[#080808] text-[var(--v2-text-base)] md:gap-2 md:p-2">
      {/* Desktop Sidebar — datar di atas kanvas #080808, tanpa bingkai berat */}
      <aside className="sticky top-0 hidden h-dvh w-[208px] shrink-0 overflow-hidden bg-[#080808] transition-[width] duration-150 ease-[var(--ease-out-console)] data-[collapsed=true]:w-10 md:top-2 md:h-[calc(100dvh-1rem)] lg:block" data-collapsed={sidebarCollapsed ? 'true' : 'false'}>
        {sidebarCollapsed ? railContent : navContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[90] flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 overflow-hidden border-r-[0.5px] border-[var(--v2-border-base)] bg-[#080808]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu admin"
              className="comfort-target absolute right-3 top-3 z-10 inline-flex size-7 items-center justify-center rounded-md text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] before:absolute before:-inset-2 before:content-['']"
            >
              <X className="size-7" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Workspace — panel #111111 berbingkai tipis 6px */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#111111] md:overflow-clip md:rounded-[6px] md:border-[0.5px] md:border-[var(--v2-border-muted)] data-[full-bleed=true]:h-dvh data-[full-bleed=true]:overflow-hidden md:data-[full-bleed=true]:h-[calc(100dvh-1rem)]" data-full-bleed={fullBleed ? 'true' : undefined}>
        <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-[var(--v2-border-muted)] bg-[#111111]/85 px-3 py-2 backdrop-blur-xl sm:h-12 sm:min-h-12 sm:gap-3 sm:px-6 max-xl:h-auto! max-xl:py-2! xl:flex-nowrap xl:py-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi admin"
              className="comfort-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] text-[var(--v2-text-base)] before:absolute before:-inset-1 before:content-[''] lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              aria-label={sidebarCollapsed ? 'Perluas sidebar admin' : 'Ciutkan sidebar admin'}
              className="hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-button-neutral)] text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-button-neutral-hover)] hover:text-[var(--v2-text-base)] lg:inline-flex"
            >
              {sidebarCollapsed ? (
                <ChevronRight aria-hidden="true" className="size-3.5" />
              ) : (
                <ChevronLeft aria-hidden="true" className="size-3.5" />
              )}
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--v2-text-muted)] hidden sm:inline">Admin</span>
              <span className="text-[var(--v2-text-muted)] hidden sm:inline">/</span>
              <h1 className="font-semibold truncate text-[var(--v2-text-base)]">{title}</h1>
            </div>
          </div>

          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2 xl:flex-nowrap">
            {canAccessNavKey(workspaceRole, 'core-engine') && (
              <AppLink
                href="/admin/core-engine"
                aria-label="Buka Core Engine"
                className="comfort-target relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-button-neutral)] px-2.5 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']"
              >
                <Zap aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-accent)]" />
                <span className="hidden 2xl:inline">Core Engine</span>
              </AppLink>
            )}
            <InboxButtons
              mode="admin"
              chatHref="/admin/pesan"
              notificationsHref="/admin/notifikasi"
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Cari halaman atau alat admin"
              className="comfort-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--v2-border-base)] text-[var(--v2-text-base)] hover:bg-[var(--v2-sidebar-hover)] before:absolute before:-inset-1 before:content-[''] sm:hidden cursor-pointer"
            >
              <Search aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Cari perintah admin (Ctrl K)"
              className={`relative hidden h-8 cursor-pointer items-center gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-button-neutral)] px-2.5 text-xs text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-button-neutral-hover)] hover:text-[var(--v2-text-base)] before:absolute before:inset-x-0 before:inset-y-[-6px] before:content-[''] ${
                sidebarCollapsed ? 'sm:inline-flex' : 'sm:inline-flex lg:hidden'
              }`}
            >
              <Search aria-hidden="true" className="size-3.5" />
              <span className="hidden md:inline">Cari</span>
              <kbd className="rounded border border-[var(--v2-border-base)] px-1 py-0.5 font-mono text-[10px] leading-none">
                Ctrl K
              </kbd>
            </button>
            {actions}
          </div>
        </header>

        <main
          className={
            fullBleed
              ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-0 pb-[calc(60px+env(safe-area-inset-bottom,0px))] lg:pb-0'
              : 'flex-1 px-4 py-5 pb-24 lg:pb-8 sm:px-6 lg:px-8 max-w-[1320px] w-full mx-auto'
          }
        >
          {children}
        </main>
      </div>

      {/* Persistent Mobile Bottom Navigation Bar for Admin Console */}
      {typeof document !== 'undefined'
        ? createPortal(
            <nav
              aria-label="Navigasi bawah admin seluler"
              data-testid="admin-mobile-bottom-nav"
              className="no-print fixed bottom-0 left-0 right-0 z-40 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[#080808]/95 backdrop-blur-xl lg:hidden"
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5 items-stretch">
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
                          ? 'text-[var(--v2-text-base)]'
                          : 'text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={
                          isActive
                            ? 'inline-flex h-7 w-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] shadow-[var(--v2-elevation-raised)]'
                            : 'inline-flex h-7 w-9 items-center justify-center rounded-[6px]'
                        }
                      >
                        <Icon
                          aria-hidden="true"
                          className="size-[18px] shrink-0"
                          strokeWidth={isActive ? 2.1 : 1.7}
                        />
                      </span>
                      <span
                        className={`whitespace-nowrap text-[10px] leading-none tracking-tight ${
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
                      ? 'text-[var(--v2-text-base)]'
                      : 'text-[var(--v2-text-faint)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={
                      menuActive
                        ? 'inline-flex h-7 w-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] shadow-[var(--v2-elevation-raised)]'
                        : 'inline-flex h-7 w-9 items-center justify-center rounded-[6px]'
                    }
                  >
                    <Menu aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.85} />
                  </span>
                  <span className="whitespace-nowrap text-[10px] font-medium leading-none tracking-tight">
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
