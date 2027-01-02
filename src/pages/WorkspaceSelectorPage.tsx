import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Crown,
  PenTool,
  Printer,
  ShieldCheck,
  Truck,
} from '../components/ui/d2-icons';
import { AppLink, useApp } from '../lib/router';
import { api, getAdminToken } from '../lib/api';
import { BrandLogo } from '../components/ui/BrandLogo';
import { normalizeRole, type RoleKey } from '../lib/rbac';
import {
  getActiveWorkspaceRole,
  getAvailableWorkspaces,
  getAllowedWorkspaceRoles,
  setActiveWorkspaceRole,
  setServerWorkspaceRoles,
} from '../lib/workspace-session';

const ICONS: Record<RoleKey, React.ComponentType<{ className?: string }>> = {
  OWNER: Crown,
  ADMIN: ShieldCheck,
  DESIGNER: PenTool,
  PRODUCTION: Printer,
  INVENTORY_QC: Boxes,
  FIELD_TEAM: Truck,
};

export function WorkspaceSelectorPage() {
  const { navigate } = useApp();
  const token = getAdminToken();
  const active = getActiveWorkspaceRole();
  const [allowedRoles, setAllowedRoles] = React.useState<RoleKey[]>(() => getAllowedWorkspaceRoles());

  React.useEffect(() => {
    if (!token) {
      navigate('/admin/login');
      return;
    }
    let alive = true;
    // Segarkan role dari server agar daftar workspace tidak bergantung pada
    // cache localStorage (mis. setelah role diubah Owner lain).
    api
      .adminMe()
      .then((me) => {
        if (!alive) return;
        const roles = (Array.isArray(me.roles) ? me.roles : [])
          .map((role) => normalizeRole(role))
          .filter((role): role is RoleKey => Boolean(role));
        if (roles.length > 0) {
          setServerWorkspaceRoles(roles);
          setAllowedRoles(getAllowedWorkspaceRoles(roles));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [token, navigate]);

  const available = getAvailableWorkspaces(allowedRoles);

  const choose = (role: RoleKey, href: string) => {
    setActiveWorkspaceRole(role);
    navigate(href);
  };

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/95 px-5 backdrop-blur sm:px-8">
        <AppLink href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
          <BrandLogo className="h-[18px] w-auto" />
        </AppLink>
        <AppLink
          href="/admin"
          className="oc-btn oc-btn-ghost comfort-target h-9 gap-1.5 px-2.5 text-xs font-medium"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Kembali ke admin</span>
        </AppLink>
      </header>

      <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col justify-center px-5 py-8 sm:px-8 lg:py-10">
        <div className="max-w-xl">
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[28px]">
            Pilih ruang kerja
          </h1>
          <p className="mt-1.5 text-[13px] leading-5 text-[var(--v2-text-muted)]">
            Workspace menentukan menu dan tindakan yang tampil. Hak akses tetap divalidasi di server.
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {available.map((ws) => {
            const Icon = ICONS[ws.key];
            const selected = active === ws.key;
            return (
              <button
                key={ws.key}
                type="button"
                onClick={() => choose(ws.key, ws.href)}
                aria-pressed={selected}
                className={`group flex h-full cursor-pointer flex-col rounded-[8px] border-[0.5px] p-4 text-left transition-colors ${
                  selected
                    ? 'border-[#3b5cf6] bg-[#3b5cf6]/10 text-[var(--v2-text-base)]'
                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-01)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`inline-flex size-8 items-center justify-center rounded-[6px] border-[0.5px] transition-colors ${
                      selected
                        ? 'border-[#3b5cf6] bg-[#3b5cf6] text-[#ffffff]'
                        : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)] group-hover:text-[var(--v2-text-base)]'
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {selected ? (
                    <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-info-fg)]">
                      Aktif
                    </span>
                  ) : (
                    <code className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                      {ws.href}
                    </code>
                  )}
                </div>

                <p className="mt-3.5 text-[14px] font-semibold tracking-[-0.015em] text-[var(--v2-text-base)]">
                  {ws.label}
                </p>
                <p className="mt-1 flex-1 text-[12.5px] leading-5 text-[var(--v2-text-muted)]">
                  {ws.description}
                </p>

                <div className="mt-4 flex items-center justify-between border-t-[0.5px] border-[var(--v2-border-muted)] pt-3 text-[12px] font-medium">
                  <span
                    className={
                      selected
                        ? 'text-[var(--v2-text-accent)]'
                        : 'text-[var(--v2-text-muted)] group-hover:text-[var(--v2-text-base)]'
                    }
                  >
                    Buka workspace
                  </span>
                  <ArrowRight
                    className="size-3.5 text-[var(--v2-text-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--v2-text-base)]"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>

        <p className="mt-6 text-[11.5px] text-[var(--v2-text-faint)]">
          Owner dapat membuka semua divisi; akun lain hanya melihat workspace yang dimiliki.
        </p>
      </main>

      <footer className="flex h-12 shrink-0 items-center justify-between border-t-[0.5px] border-[var(--v2-border-muted)] px-5 text-[11.5px] text-[var(--v2-text-faint)] sm:px-8">
        <span>Akses khusus tim internal in.torma</span>
        <span className="font-mono text-[10px]">v2</span>
      </footer>
    </div>
  );
}
