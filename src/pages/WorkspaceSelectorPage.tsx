import React from 'react';
import { ArrowRight, Briefcase, Palette, PackageCheck, Shield, Wrench } from 'lucide-react';
import { AppLink, useApp } from '../lib/router';
import { getAdminToken } from '../lib/api';
import { BrandLogo } from '../components/ui/BrandLogo';
import { ROLE_LABELS, type RoleKey } from '../lib/rbac';
import {
  getActiveWorkspaceRole,
  getAvailableWorkspaces,
  getAllowedWorkspaceRoles,
  setActiveWorkspaceRole,
} from '../lib/workspace-session';

const ICONS: Record<RoleKey, React.ComponentType<{ className?: string }>> = {
  OWNER: Shield,
  ADMIN: Briefcase,
  DESIGNER: Palette,
  PRODUCTION: Wrench,
  INVENTORY_QC: PackageCheck,
};

export function WorkspaceSelectorPage() {
  const { navigate } = useApp();
  const token = getAdminToken();
  const active = getActiveWorkspaceRole();

  React.useEffect(() => {
    if (!token) navigate('/admin/login');
  }, [token, navigate]);

  // Daftar workspace berasal dari role server (fallback OWNER untuk kompatibilitas lama).
  const allowedRoles = getAllowedWorkspaceRoles();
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
                className={`group rounded-xl border p-5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--brand)] bg-[var(--surface)] shadow-[var(--shadow-brand)]'
                    : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                    <Icon className="size-5 text-[var(--text-secondary)]" />
                  </div>
                  {selected ? (
                    <span className="rounded-full bg-[var(--brand)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--brand)]">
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
          Catatan fase 1: assignment role server-side masih memakai kompatibilitas admin lama (OWNER).
          Pembatasan final akan aktif setelah membership role di database dihubungkan ke akun.
        </p>
      </div>
    </div>
  );
}
