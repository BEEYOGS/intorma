'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Settings2, ShieldCheck } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { ROLE_KEYS, type RoleKey } from '../../../src/lib/rbac';

interface AdminUserRow {
  username: string;
  label: string;
  active: boolean;
  roles: string[];
}

export default function AdminPengaturanPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<RoleKey>('FIELD_TEAM');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Hanya OWNER dengan sesi aktif yang dapat mengelola akun.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        users?: AdminUserRow[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal memuat akun admin (${res.status}).`);
      setUsers(json.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat akun admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ username, password, label, roles: [role] }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk membuat akun.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal membuat akun.');
      setMessage(`Akun ${username} berhasil dibuat.`);
      setUsername('');
      setPassword('');
      setLabel('');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun.');
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = async () => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi OWNER diperlukan untuk mengunduh backup.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal mengekspor backup database.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `intorma-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Backup JSON database berhasil diunduh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor backup database.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <NextAdminShell title="Pengaturan & Backup">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Pengaturan, Akun &amp; Backup
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {users.length} akun terdaftar · kelola akses divisi dan ekspor cadangan JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat ulang
          </button>
          <Link
            href="/admin/pengaturan/control-center"
            className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
          >
            <Settings2 className="size-3.5" aria-hidden="true" />
            Owner Control Center
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => void downloadBackup()}
            className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3.5 text-xs font-semibold disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Ekspor Backup JSON
          </button>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
      )}

      <section className="oc-card space-y-4 p-5">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--v2-text-base)]">
          <ShieldCheck className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
          Tambah Akun Divisi (OWNER)
        </h2>
        <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (mis. Tim Pasang 1)"
            className="oc-input h-10 rounded-[4px] px-3 text-sm"
          />
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="oc-input h-10 rounded-[4px] px-3 text-sm"
          />
          <input
            required
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min. 8 karakter)"
            className="oc-input h-10 rounded-[4px] px-3 text-sm"
          />
          <Select
            aria-label="Role akun"
            value={role}
            onChange={(e) => setRole(e.target.value as RoleKey)}
          >
            {ROLE_KEYS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
            >
              Buat Akun
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
        <table className="w-full min-w-[480px] border-collapse text-left text-xs">
          <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
            <tr>
              <th className="px-4 py-2.5">Username</th>
              <th className="px-4 py-2.5">Label</th>
              <th className="px-4 py-2.5">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--v2-border-muted)]">
            {loading ? (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-[var(--v2-text-muted)]">
                  Memuat daftar akun…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-[var(--v2-text-faint)]">
                  Belum ada akun admin terdaftar.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.username} className="hover:bg-[var(--v2-row-hover)]">
                  <td className="px-4 py-2.5 font-mono font-medium text-[var(--v2-text-base)]">
                    {u.username}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--v2-text-muted)]">{u.label || '—'}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-[var(--v2-text-faint)]">
                    {u.roles.join(', ')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </NextAdminShell>
  );
}
