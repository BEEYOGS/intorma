import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Check,
  CreditCard,
  Crown,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  MessageCircle,
  PenTool,
  Printer,
  ShieldCheck,
  Truck,
} from '../../components/ui/d2-icons';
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

const ROLE_ORDER: RoleKey[] = [
  'OWNER',
  'ADMIN',
  'DESIGNER',
  'PRODUCTION',
  'INVENTORY_QC',
  'FIELD_TEAM',
];

interface HealthSnapshot {
  state: 'checking' | 'online' | 'offline';
  db?: string;
  latencyMs?: number;
  wa?: boolean;
  waProvider?: string;
  midtrans?: boolean;
  midtransEnv?: string;
  drive?: boolean;
}

type StatusTone = 'ok' | 'warn' | 'muted' | 'danger';

function statusDotClass(tone: StatusTone): string {
  switch (tone) {
    case 'ok':
      return 'bg-[#6bd586]';
    case 'warn':
      return 'bg-[#f2cf76]';
    case 'danger':
      return 'bg-[#f17471]';
    default:
      return 'bg-[#8e8e8e]';
  }
}

function statusTextClass(tone: StatusTone): string {
  switch (tone) {
    case 'ok':
      return 'text-[var(--v2-text-base)]';
    case 'warn':
      return 'text-[var(--v2-warning-fg)]';
    case 'danger':
      return 'text-[var(--v2-danger-fg)]';
    default:
      return 'text-[var(--v2-text-faint)]';
  }
}

export function AdminLoginPage() {
  const { navigate } = useApp();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [secretRequired, setSecretRequired] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [health, setHealth] = useState<HealthSnapshot>({ state: 'checking' });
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

    fetch('/api/health', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error('health');
        const data = (await r.json()) as {
          ok?: boolean;
          db?: string | { ok?: boolean; mode?: string; driver?: string; latencyMs?: number };
          latencyMs?: number;
          gateways?: {
            midtrans?: boolean;
            midtransEnv?: string;
            wa?: boolean;
            waProvider?: string;
            drive?: boolean;
          };
        };
        if (!active) return;
        const dbLabel =
          typeof data.db === 'string'
            ? data.db
            : data.db && typeof data.db === 'object'
              ? data.db.driver || data.db.mode || (data.db.ok === false ? 'offline' : 'aktif')
              : undefined;
        const latency =
          typeof data.latencyMs === 'number'
            ? data.latencyMs
            : data.db && typeof data.db === 'object' && typeof data.db.latencyMs === 'number'
              ? data.db.latencyMs
              : undefined;
        setHealth({
          state: data.ok ? 'online' : 'offline',
          db: dbLabel,
          latencyMs: latency,
          wa: data.gateways?.wa,
          waProvider: data.gateways?.waProvider,
          midtrans: data.gateways?.midtrans,
          midtransEnv: data.gateways?.midtransEnv,
          drive: data.gateways?.drive,
        });
      })
      .catch(() => {
        if (active) setHealth({ state: 'offline' });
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
          setError(
            `Akun ini tidak memiliki akses ke workspace ${ROLE_LABELS[decision.selected]}. ` +
              `Divisi yang tersedia: ${decision.allowed.map((r) => ROLE_LABELS[r]).join(', ')}.`,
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

  const ActiveIcon = selectedRole ? ROLE_ICONS[selectedRole] : Lock;

  const serviceRows: Array<{
    key: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    value: string;
    tone: StatusTone;
  }> = [
    {
      key: 'db',
      label: 'Database',
      Icon: Database,
      value:
        health.state === 'checking'
          ? 'Memeriksa'
          : health.state === 'offline'
            ? 'Offline'
            : `${health.db ?? 'aktif'}${health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}`,
      tone:
        health.state === 'online'
          ? 'ok'
          : health.state === 'offline'
            ? 'danger'
            : 'muted',
    },
    {
      key: 'wa',
      label: 'WhatsApp',
      Icon: MessageCircle,
      value:
        health.state === 'checking'
          ? 'Memeriksa'
          : health.wa
            ? health.waProvider ?? 'Aktif'
            : 'Nonaktif',
      tone: health.state === 'checking' ? 'muted' : health.wa ? 'ok' : 'muted',
    },
    {
      key: 'pay',
      label: 'Pembayaran',
      Icon: CreditCard,
      value:
        health.state === 'checking'
          ? 'Memeriksa'
          : health.midtrans
            ? health.midtransEnv === 'production'
              ? 'Live'
              : 'Sandbox'
            : 'Nonaktif',
      tone:
        health.state === 'checking'
          ? 'muted'
          : health.midtrans
            ? health.midtransEnv === 'production'
              ? 'ok'
              : 'warn'
            : 'muted',
    },
    {
      key: 'drive',
      label: 'Berkas',
      Icon: HardDrive,
      value:
        health.state === 'checking'
          ? 'Memeriksa'
          : health.drive
            ? 'Google Drive'
            : 'Lokal',
      tone: health.state === 'checking' ? 'muted' : health.drive ? 'ok' : 'muted',
    },
  ];

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[var(--v2-bg-deep)] text-[var(--v2-text-base)]">
      {/* Header tunggal ringkas */}
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/95 px-5 backdrop-blur sm:px-8">
        <AppLink href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
          <BrandLogo className="h-[18px] w-auto" />
        </AppLink>

        <div className="flex items-center gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)] sm:inline-flex"
            aria-live="polite"
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                health.state === 'online'
                  ? 'bg-[#6bd586]'
                  : health.state === 'offline'
                    ? 'bg-[#f17471]'
                    : 'bg-[#8e8e8e]'
              }`}
            />
            {health.state === 'online'
              ? 'Server online'
              : health.state === 'offline'
                ? 'API gangguan'
                : 'Memeriksa'}
          </span>

          <AppLink
            href="/"
            className="oc-btn oc-btn-ghost comfort-target h-9 gap-1.5 px-2.5 text-xs font-medium"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Kembali ke toko</span>
          </AppLink>
        </div>
      </header>

      {/* Area utama terpusat & seimbang */}
      <main className="mx-auto flex w-full max-w-[960px] flex-1 items-center px-5 py-8 sm:px-8 lg:py-12">
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-center lg:gap-12">
          {/* Kolom kiri: ringkasan ruang kerja & pratinjau divisi terpilih */}
          <section className="hidden space-y-6 lg:block" aria-label="Ringkasan ruang kerja">
            <div className="space-y-2.5">
              <h1 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.03em] text-[var(--v2-text-base)]">
                Ruang kerja internal in.torma
              </h1>
              <p className="max-w-md text-[13.5px] leading-6 text-[var(--v2-text-muted)]">
                Kelola pesanan masuk, antrean produksi, proofing desain, pembayaran, dan stok bahan
                dari satu tempat.
              </p>
            </div>

            {/* Pratinjau divisi aktif */}
            <div className="rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
              <div className="flex items-start gap-3">
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-[6px] border-[0.5px] transition-colors ${
                    selectedRole
                      ? 'border-[#3b5cf6] bg-[#3b5cf6] text-[#ffffff]'
                      : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                  }`}
                >
                  <ActiveIcon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-[var(--v2-text-base)]">
                      {selectedRole ? ROLE_LABELS[selectedRole] : 'Belum ada divisi dipilih'}
                    </p>
                    {selectedRole && (
                      <code className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
                        {getWorkspaceHome(selectedRole)}
                      </code>
                    )}
                  </div>
                  <p className="mt-1 text-[12.5px] leading-5 text-[var(--v2-text-muted)]">
                    {selectedRole
                      ? ROLE_DESCRIPTIONS[selectedRole]
                      : 'Pilih divisi di formulir sebelah kanan untuk melihat ringkasan akses dan membuka kolom sandi.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Status layanan langsung dari /api/health */}
            <div className="overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
              <div className="flex items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] px-4 py-2.5">
                <p className="text-[11.5px] font-medium text-[var(--v2-text-muted)]">
                  Status layanan
                </p>
                <span className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                  {health.state === 'online'
                    ? 'aktif'
                    : health.state === 'offline'
                      ? 'terputus'
                      : 'memeriksa'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-px bg-[var(--v2-border-muted)]">
                {serviceRows.map(({ key, label, Icon, value, tone }) => (
                  <div
                    key={key}
                    className="flex flex-col gap-1.5 bg-[var(--v2-bg-base)] px-4 py-3"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--v2-text-faint)]">
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[12px] font-medium tabular-nums ${statusTextClass(tone)}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-1.5 shrink-0 rounded-full ${statusDotClass(tone)}`}
                      />
                      <span className="truncate">{value}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-[11.5px] text-[var(--v2-text-faint)]">
              Semua sesi dan hak akses divisi divalidasi langsung di server.
            </p>
          </section>

          {/* Kolom kanan: kartu masuk terfokus */}
          <div className="mx-auto w-full max-w-[420px] rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-6 sm:p-7">
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center gap-2 font-mono text-[10px] text-[var(--v2-text-faint)] lg:hidden">
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${
                    health.state === 'online'
                      ? 'bg-[#6bd586]'
                      : health.state === 'offline'
                        ? 'bg-[#f17471]'
                        : 'bg-[#8e8e8e]'
                  }`}
                />
                <span>
                  {health.state === 'online'
                    ? `API ${health.db ?? 'ok'}${health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}`
                    : health.state === 'offline'
                      ? 'API tidak terjangkau'
                      : 'Memeriksa server…'}
                </span>
              </div>
              <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
                {needsSetup ? 'Atur sandi awal' : 'Masuk ke konsol'}
              </h2>
              <p className="text-[13px] leading-5 text-[var(--v2-text-muted)]">
                {needsSetup
                  ? 'Buat sandi pertama untuk mengamankan akses studio.'
                  : 'Pilih divisi lalu masukkan sandi kerja Anda.'}
              </p>
            </div>

            {secretRequired && (
              <p
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--v2-warning-fg)]"
              >
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <code className="font-mono">ADMIN_SECRET</code> belum diisi di environment server.
                  Login dinonaktifkan sampai pemilik deployment menambahkannya.
                </span>
              </p>
            )}

            {!needsSetup && (
              <section aria-label="Pilih divisi untuk masuk" className="mt-6 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[var(--v2-text-muted)]">
                    Divisi
                  </span>
                  {selectedRole && (
                    <span className="font-mono text-[11px] text-[var(--v2-text-accent)]">
                      {ROLE_LABELS[selectedRole]}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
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
                        className={`group relative flex min-h-[58px] cursor-pointer flex-col justify-between rounded-[6px] border-[0.5px] p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#3b5cf6] bg-[#3b5cf6]/10 text-[var(--v2-text-base)]'
                            : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className={`inline-flex size-6 items-center justify-center rounded-[4px] border-[0.5px] transition-colors ${
                              active
                                ? 'border-[#3b5cf6] bg-[#3b5cf6] text-[#ffffff]'
                                : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)] group-hover:text-[var(--v2-text-base)]'
                            }`}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                          </span>
                          {active && (
                            <span
                              aria-hidden="true"
                              className="inline-flex size-4 items-center justify-center rounded-full bg-[#3b5cf6] text-[#ffffff]"
                            >
                              <Check className="size-2.5" />
                            </span>
                          )}
                        </div>
                        <span className="mt-2 truncate text-[12px] font-medium leading-tight">
                          {ROLE_LABELS[role]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="mt-6 border-t-[0.5px] border-[var(--v2-border-muted)] pt-5">
              {!needsSetup && !selectedRole ? (
                <p className="flex items-center gap-2 text-[12.5px] text-[var(--v2-text-faint)]">
                  <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Pilih divisi di atas untuk membuka kolom sandi.</span>
                </p>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <FormField
                    id="admin-password"
                    label={
                      needsSetup
                        ? 'Password baru (min. 8 karakter)'
                        : `Password ${selectedRole ? ROLE_LABELS[selectedRole] : 'Admin'}`
                    }
                    required
                    error={error}
                  >
                    <div className="relative">
                      <Input
                        id="admin-password"
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={needsSetup ? 'Minimal 8 karakter' : 'Masukkan sandi kerja'}
                        hasError={Boolean(error)}
                        className="h-11 rounded-[6px] bg-[var(--v2-bg-deep)] pr-11 text-[13px]"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-[4px] text-[var(--v2-text-faint)] transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-[var(--v2-text-base)]"
                      >
                        {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </FormField>

                  {needsSetup && (
                    <FormField id="admin-password-confirm" label="Ulangi password" required>
                      <Input
                        id="admin-password-confirm"
                        type={showPass ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang password"
                        className="h-11 rounded-[6px] bg-[var(--v2-bg-deep)] text-[13px]"
                      />
                    </FormField>
                  )}

                  <Button
                    type="submit"
                    loading={loading || checkingStatus}
                    disabled={secretRequired}
                    className="h-11 w-full justify-center gap-2 rounded-[6px] px-4 text-[13px] font-semibold"
                  >
                    <span>{needsSetup ? 'Simpan & masuk' : 'Masuk ke konsol'}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="flex h-12 shrink-0 items-center justify-between border-t-[0.5px] border-[var(--v2-border-muted)] px-5 text-[11.5px] text-[var(--v2-text-faint)] sm:px-8">
        <span>Akses khusus tim internal in.torma</span>
        <span className="font-mono text-[10px]">{needsSetup ? 'setup' : 'v2'}</span>
      </footer>
    </div>
  );
}
