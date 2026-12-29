import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Boxes, Crown, Eye, EyeOff, Lock, PenTool, Printer, ShieldCheck, Truck } from '../../components/ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';
import { api, setAdminToken } from '../../lib/api';
import {
  resolveLoginWorkspace,
  setServerWorkspaceRoles,
  setActiveWorkspaceRole,
  getWorkspaceHome,
} from '../../lib/workspace-session';
import { normalizeRole, ROLE_DESCRIPTIONS, ROLE_LABELS, type RoleKey } from '../../lib/rbac';
import { Button } from '../../components/ui/Button';
import { FormField, Input } from '../../components/ui/Input';
import { BrandLogo } from '../../components/ui/BrandLogo';

const ROLE_ICONS: Record<RoleKey, React.ComponentType<{ className?: string }>> = {
  OWNER: Crown,
  ADMIN: ShieldCheck,
  DESIGNER: PenTool,
  PRODUCTION: Printer,
  INVENTORY_QC: Boxes,
  FIELD_TEAM: Truck,
};

const ROLE_ORDER: RoleKey[] = ['OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'];

export function AdminLoginPage() {
  const { navigate } = useApp();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [secretRequired, setSecretRequired] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [selectedRole, setSelectedRole] = useState<RoleKey | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .adminAuthStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        setSecretRequired(res.secretRequired === true);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('Masukkan password admin.');
      return;
    }

    if (needsSetup) {
      if (password.length < 8) {
        setError('Password admin minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = needsSetup
        ? await api.adminBootstrap(password)
        : await api.adminLogin(password);
      const roles = Array.isArray((res as { roles?: unknown }).roles)
        ? ((res as { roles?: unknown[] }).roles || [])
            .map((r) => normalizeRole(r))
            .filter((r): r is RoleKey => Boolean(r))
        : [];
      if (roles.length > 0) {
        const decision = resolveLoginWorkspace(selectedRole, roles);
        if (decision.status === 'denied') {
          // Jangan simpan token / masuk diam-diam ke role lain. Pilihan divisi
          // harus cocok dengan role akun; tampilkan role yang tersedia.
          setError(
            `Akun ini tidak memiliki akses ke workspace ${ROLE_LABELS[decision.selected]}. ` +
              `Divisi yang tersedia untuk akun ini: ${decision.allowed.map((r) => ROLE_LABELS[r]).join(', ')}.`,
          );
          return;
        }
        setAdminToken(res.token);
        setServerWorkspaceRoles(roles);
        if (decision.status === 'enter') {
          setActiveWorkspaceRole(decision.role);
          navigate(decision.href);
        } else {
          setActiveWorkspaceRole(null);
          navigate(decision.href);
        }
      } else {
        // Compat: server lama belum kirim roles.
        setAdminToken(res.token);
        setServerWorkspaceRoles(null);
        if (selectedRole) {
          setActiveWorkspaceRole(selectedRole);
          navigate(getWorkspaceHome(selectedRole));
        } else {
          navigate('/admin');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password tidak valid.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[var(--bg-subtle)] text-[var(--text-primary)] px-4 py-8">
      <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between">
        <AppLink href="/" aria-label="in.torma beranda" className="inline-flex items-center">
          <BrandLogo className="h-6 w-auto" />
        </AppLink>
        <AppLink
          href="/"
          className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          Kembali ke toko
        </AppLink>
      </div>

      <main className="mx-auto w-full max-w-sm">
        <div className="oc-card p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              {needsSetup ? <ShieldCheck className="size-3.5" /> : <Lock className="size-3.5" />}
              <span className="font-mono text-xs">
                {needsSetup ? 'Setup Awal Konsol' : 'Akses Konsol Admin'}
              </span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em]">
              {needsSetup ? 'Buat Password Admin' : 'Masuk Admin'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {needsSetup
                ? 'Atur password admin pertama kali untuk mengamankan konsol operasional studio.'
                : 'Kelola pesanan, layanan, pembayaran, dan laporan operasional studio.'}
            </p>
            {!needsSetup && (
              <div className="mt-3 space-y-2" aria-label="Pilih divisi untuk masuk">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Pilih divisi Anda, lalu masukkan password.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_ORDER.map((role) => {
                    const Icon = ROLE_ICONS[role];
                    const active = selectedRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => {
                          setSelectedRole(role);
                          setError('');
                        }}
                        aria-pressed={active}
                        title={ROLE_DESCRIPTIONS[role]}
                        className={`inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-accent)]/15 text-[var(--v2-text-accent)]'
                            : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                        {ROLE_LABELS[role]}
                      </button>
                    );
                  })}
                </div>
                {selectedRole && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Masuk sebagai <span className="font-medium text-[var(--text-primary)]">{ROLE_LABELS[selectedRole]}</span>.
                  </p>
                )}
              </div>
            )}
          </div>

          {secretRequired && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/5 px-3 py-2 text-xs text-[var(--warning)]"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Server belum dikonfigurasi: <code className="font-mono">ADMIN_SECRET</code> belum diset.
                Login admin dinonaktifkan sampai pemilik deployment mengisi variabel tersebut.
              </span>
            </p>
          )}

          {(!needsSetup && !selectedRole) ? (
            <p className="rounded-md border border-dashed border-[var(--border)] px-3 py-4 text-center text-xs text-[var(--text-muted)]">
              Pilih divisi di atas untuk menampilkan kolom password.
            </p>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              id="admin-password"
              label={needsSetup ? 'Password Baru (min. 8 karakter)' : 'Password'}
              required
              error={error}
            >
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimal 8 karakter' : 'Masukkan password'}
                  hasError={Boolean(error)}
                  className="pr-10"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FormField>

            {needsSetup && (
              <FormField id="admin-password-confirm" label="Ulangi Password" required>
                <Input
                  id="admin-password-confirm"
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password"
                />
              </FormField>
            )}

            <Button
              type="submit"
              loading={loading || checkingStatus}
              disabled={secretRequired}
              className="w-full"
            >
              <span>{needsSetup ? 'Simpan & Masuk' : 'Masuk ke Konsol'}</span>
              <ArrowRight className="size-4" />
            </Button>
          </form>
          )}
        </div>
      </main>

      <p className="text-center font-mono text-xs text-[var(--text-muted)]">
        in.torma Operations Console
      </p>
    </div>
  );
}
