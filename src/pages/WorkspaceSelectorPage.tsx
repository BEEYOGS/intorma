import React from 'react';
import { ArrowRight, Briefcase, Palette, PackageCheck, Shield, Truck, Wrench } from '../components/ui/d2-icons';
import { AppLink, useApp } from '../lib/router';
import { api, getAdminToken } from '../lib/api';
import { BrandLogo } from '../components/ui/BrandLogo';
import { normalizeRole, ROLE_LABELS, type RoleKey } from '../lib/rbac';
import {
  getActiveWorkspaceRole,
  getAvailableWorkspaces,
  getAllowedWorkspaceRoles,
  setActiveWorkspaceRole,
  setServerWorkspaceRoles,
} from '../lib/workspace-session';

const ICONS: Record<RoleKey, React.ComponentType<{ className?: string }>> = {
  OWNER: Shield,
  ADMIN: Briefcase,
  DESIGNER: Palette,
  PRODUCTION: Wrench,
  INVENTORY_QC: PackageCheck,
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
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)] px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo className="h-6 w-auto" />
          <AppLink href="/admin" className="text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            Kembali ke admin
          </AppLink>
        </div>

        <div className="mt-10 max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--text-muted)]">Pilih Workspace</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Masuk sesuai peran kerja</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
            Workspace menentukan menu dan tindakan yang relevan. Izin tetap divalidasi di server;
            memilih workspace bukan cara mendapatkan akses baru.
          </p>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {available.map((ws) => {
            const Icon = ICONS[ws.key];
            const selected = active === ws.key;
            return (
              <button
                key={ws.key}
                type="button"
                onClick={() => choose(ws.key, ws.href)}
                className={`group rounded-lg border p-5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--v2-border-focus)] bg-[var(--surface)] shadow-[var(--v2-elevation-raised)]'
                    : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                    <Icon className="size-5 text-[var(--text-secondary)]" />
                  </div>
                  {selected ? (
                    <span className="rounded-full bg-[var(--v2-bg-accent)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--v2-text-accent)]">
                      Aktif
                    </span>
                  ) : null}
                </div>
                <p className="mt-4 text-base font-semibold text-[var(--text-primary)]">{ws.label}</p>
                <p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">{ws.description}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                  Buka workspace <ArrowRight className="size-4" />
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-6 text-xs text-[var(--text-muted)]">
          Owner dapat membuka semua workspace divisi; role lain hanya workspace yang dimilikinya.
          Pilihan workspace hanya mengatur menu yang tampil — izin data tetap divalidasi server.
        </p>
      </div>
    </div>
  );
}
