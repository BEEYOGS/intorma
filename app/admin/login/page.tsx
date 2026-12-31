'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Crown,
  Eye,
  EyeOff,
  PenTool,
  Printer,
  ShieldCheck,
  Truck,
} from '../../../src/components/ui/d2-icons';
import { normalizeRole, ROLE_DESCRIPTIONS, ROLE_LABELS, type RoleKey } from '../../../src/lib/rbac';
import { getWorkspaceHome, resolveLoginWorkspace } from '../../../src/lib/workspace-session';
import { NEXT_ADMIN_TOKEN_KEY } from '../../_components/NextAdminShell';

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

const ROLE_CODE: Record<RoleKey, string> = {
  OWNER: '01',
  ADMIN: '02',
  DESIGNER: '03',
  PRODUCTION: '04',
  INVENTORY_QC: '05',
  FIELD_TEAM: '06',
};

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

function CropMarks() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span className="absolute left-3 top-3 h-3 w-[0.5px] bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute left-3 top-3 h-[0.5px] w-3 bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute right-3 top-3 h-3 w-[0.5px] bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute right-3 top-3 h-[0.5px] w-3 bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute bottom-3 left-3 h-3 w-[0.5px] bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute bottom-3 left-3 h-[0.5px] w-3 bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute bottom-3 right-3 h-3 w-[0.5px] bg-[rgba(255,255,255,0.24)]" />
      <span className="absolute bottom-3 right-3 h-[0.5px] w-3 bg-[rgba(255,255,255,0.24)]" />
    </div>
  );
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<RoleKey | null>(null);
  const [secretRequired, setSecretRequired] = useState(false);
  const [health, setHealth] = useState<HealthSnapshot>({ state: 'checking' });
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth-status', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) return;
        const data = (await r.json()) as { secretRequired?: boolean };
        if (active) setSecretRequired(data.secretRequired === true);
      })
      .catch(() => undefined);

    fetch('/api/health', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error('health');
        const data = (await r.json()) as {
          ok?: boolean;
          db?: string;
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
        setHealth({
          state: data.ok ? 'online' : 'offline',
          db: data.db,
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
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
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        roles?: unknown[];
        error?: string;
      };
      if (!res.ok || !json.token) {
        setError(json.error || 'Login gagal.');
        return;
      }
      const roles = Array.isArray(json.roles)
        ? json.roles.map((r) => normalizeRole(r)).filter((r): r is RoleKey => Boolean(r))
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
        window.sessionStorage.setItem(NEXT_ADMIN_TOKEN_KEY, json.token);
        router.replace(decision.href);
        return;
      }
      window.sessionStorage.setItem(NEXT_ADMIN_TOKEN_KEY, json.token);
      router.replace(selectedRole ? getWorkspaceHome(selectedRole) : '/admin');
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#080808] text-[var(--v2-text-base)] lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(420px,0.88fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r-[0.5px] border-[var(--v2-border-base)] bg-[#080808] p-10 lg:flex xl:p-12">
        <CropMarks />

        <div className="flex items-center justify-between gap-4 border-b-[0.5px] border-[var(--v2-border-muted)] pb-5">
          <Link href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
            <img
              src="/int.svg"
              alt="in.torma"
              width={11811}
              height={2545}
              className="block h-5 w-auto select-none object-contain"
              draggable={false}
            />
          </Link>
          <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">
            <span>OPS-CONSOLE</span>
            <span className="h-2.5 w-[0.5px] bg-[var(--v2-border-strong)]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 tabular-nums">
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
                ? 'SISTEM SIAP'
                : health.state === 'offline'
                  ? 'GANGGUAN API'
                  : 'MEMERIKSA'}
            </span>
          </div>
        </div>

        <div className="my-10 space-y-10">
          <div className="max-w-lg space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8e8e8e]">
              Ruang Kerja Internal · Percetakan &amp; Desain
            </p>
            <h1 className="text-[44px] font-semibold leading-[1.03] tracking-[-0.04em] text-[#fafafa] xl:text-[52px]">
              Meja kendali
              <span className="block text-[#8e8e8e]">cetak &amp; pesanan.</span>
            </h1>
          </div>

          <div className="border-y-[0.5px] border-[var(--v2-border-base)]">
            <dl className="grid grid-cols-4 divide-x-[0.5px] divide-[var(--v2-border-muted)]">
              <div className="py-3 pr-3">
                <dt className="font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">DB</dt>
                <dd className="mt-1 truncate font-mono text-[11px] tabular-nums text-[#fafafa]">
                  {health.state === 'checking'
                    ? '—'
                    : health.state === 'offline'
                      ? 'offline'
                      : `${health.db ?? 'aktif'}${health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}`}
                </dd>
              </div>
              <div className="px-3 py-3">
                <dt className="font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">WA</dt>
                <dd className="mt-1 truncate font-mono text-[11px] text-[#fafafa]">
                  {health.state === 'checking'
                    ? '—'
                    : health.wa
                      ? health.waProvider ?? 'aktif'
                      : 'nonaktif'}
                </dd>
              </div>
              <div className="px-3 py-3">
                <dt className="font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">BAYAR</dt>
                <dd className="mt-1 truncate font-mono text-[11px] text-[#fafafa]">
                  {health.state === 'checking'
                    ? '—'
                    : health.midtrans
                      ? health.midtransEnv === 'production'
                        ? 'live'
                        : 'sandbox'
                      : 'nonaktif'}
                </dd>
              </div>
              <div className="py-3 pl-3">
                <dt className="font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">FILE</dt>
                <dd className="mt-1 truncate font-mono text-[11px] text-[#fafafa]">
                  {health.state === 'checking' ? '—' : health.drive ? 'drive' : 'lokal'}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-[0.1em] text-[#8e8e8e]">
              <span>STASIUN DIVISI</span>
              <span>01 — 06</span>
            </div>
            <ul className="divide-y-[0.5px] divide-[var(--v2-border-muted)] border-y-[0.5px] border-[var(--v2-border-muted)]">
              {ROLE_ORDER.map((role) => {
                const active = selectedRole === role;
                return (
                  <li key={role}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRole(role);
                        setError('');
                      }}
                      aria-pressed={active}
                      className={`relative flex w-full items-center gap-4 px-2 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#111111] text-[#fafafa]'
                          : 'text-[#aeaeae] hover:bg-[var(--v2-row-hover)] hover:text-[#fafafa]'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-[2px] bg-[#3b5cf6]"
                        />
                      )}
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? 'text-[#a2bcff]' : 'text-[#8e8e8e]'
                        }`}
                      >
                        {ROLE_CODE[role]}
                      </span>
                      <span className="w-32 shrink-0 text-[12.5px] font-medium">
                        {ROLE_LABELS[role]}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-[#8e8e8e]">
                        {ROLE_DESCRIPTIONS[role]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t-[0.5px] border-[var(--v2-border-muted)] pt-5">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="size-1.5 bg-[#00a6d6]" />
            <span className="size-1.5 bg-[#d4267e]" />
            <span className="size-1.5 bg-[#e5c100]" />
            <span className="size-1.5 bg-[#fafafa]" />
            <span className="ml-2 font-mono text-[10px] tracking-[0.08em] text-[#8e8e8e]">
              CMYK · WIB
            </span>
          </div>
          <span className="font-mono text-[10px] tracking-[0.06em] text-[#8e8e8e]">
            in.torma / print ops
          </span>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col justify-between bg-[#111111]">
        <header className="flex h-12 shrink-0 items-center justify-between border-b-[0.5px] border-[var(--v2-border-muted)] px-5 sm:px-8">
          <Link href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center lg:hidden">
            <img
              src="/int.svg"
              alt="in.torma"
              width={11811}
              height={2545}
              className="block h-[18px] w-auto select-none object-contain"
              draggable={false}
            />
          </Link>
          <span className="hidden font-mono text-[10px] tracking-[0.1em] text-[#8e8e8e] lg:inline">
            AUTENTIKASI / HMAC
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#aeaeae] transition-colors hover:text-[#fafafa]"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Kembali ke toko</span>
          </Link>
        </header>

        <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10 sm:px-8">
          <div className="space-y-8">
            <div className="space-y-2">
              <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.03em] text-[#fafafa]">
                Masuk ke Konsol
              </h2>
              <p className="text-[13px] leading-5 text-[#aeaeae]">
                Pilih divisi lalu masukkan sandi kerja untuk melanjutkan.
              </p>
            </div>

            {secretRequired && (
              <p
                role="alert"
                className="flex items-start gap-2.5 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--v2-warning-fg)]"
              >
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <code className="font-mono">ADMIN_SECRET</code> belum diisi di environment server.
                </span>
              </p>
            )}

            <section aria-label="Pilih divisi untuk masuk" className="space-y-3">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.1em] text-[#8e8e8e]">
                <span>01 / PILIH DIVISI</span>
                {selectedRole && (
                  <span className="text-[#a2bcff]">
                    {ROLE_CODE[selectedRole]} · {ROLE_LABELS[selectedRole].toUpperCase()}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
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
                      className={`flex min-h-11 items-center gap-2 rounded-[4px] border-[0.5px] px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--v2-border-focus)] bg-[#3b5cf6]/12 text-[#fafafa]'
                          : 'border-[var(--v2-border-base)] bg-[#080808] text-[#aeaeae] hover:border-[var(--v2-border-strong)] hover:text-[#fafafa]'
                      }`}
                    >
                      <Icon
                        className={`size-3.5 shrink-0 ${active ? 'text-[#a2bcff]' : 'text-[#8e8e8e]'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                        {ROLE_LABELS[role]}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#8e8e8e]">
                        {ROLE_CODE[role]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="border-t-[0.5px] border-[var(--v2-border-muted)] pt-6">
              <p className="mb-3 font-mono text-[10px] tracking-[0.1em] text-[#8e8e8e]">
                02 / VERIFIKASI SANDI
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="flex flex-col gap-1.5 text-xs">
                  <span className="font-medium text-[#aeaeae]">
                    Password · {selectedRole ? ROLE_LABELS[selectedRole] : 'Admin'}
                  </span>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan sandi kerja"
                      className="oc-input h-11 w-full rounded-[4px] bg-[#080808] px-3 pr-10 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-[4px] text-[#8e8e8e] hover:text-[#fafafa] cursor-pointer"
                    >
                      {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </label>
                {error && (
                  <p
                    role="alert"
                    className="rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2.5 py-2 text-xs text-[var(--v2-danger-fg)]"
                  >
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading || secretRequired}
                  className="oc-btn oc-btn-primary h-11 w-full justify-between rounded-[4px] px-4 text-[13px] font-semibold disabled:opacity-50"
                >
                  <span>{loading ? 'Memeriksa…' : 'Masuk ke Konsol'}</span>
                  <span className="font-mono text-[10px] opacity-70" aria-hidden="true">
                    Enter ↵
                  </span>
                </button>
              </form>
            </div>
          </div>
        </main>

        <footer className="flex h-11 shrink-0 items-center justify-between border-t-[0.5px] border-[var(--v2-border-muted)] px-5 font-mono text-[10px] text-[#8e8e8e] sm:px-8">
          <span>Akses khusus tim internal</span>
          <span>in.torma v2</span>
        </footer>
      </div>
    </div>
  );
}
