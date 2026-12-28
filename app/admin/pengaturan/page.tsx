'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Settings2, ShieldCheck } from '../../../src/components/ui/d2-icons';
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<RoleKey>('FIELD_TEAM');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadUsers = () => {
    fetch('/api/admin/users', { headers: { authorization: `Bearer ${getNextAdminToken()}` } })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as { users?: AdminUserRow[]; error?: string };
        if (!res.ok) setError(json.error || 'Hanya OWNER yang dapat mengelola akun.');
        else setUsers(json.users ?? []);
      })
      .catch(() => setError('Gagal memuat akun admin.'));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({ username, password, label, roles: [role] }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal membuat akun.');
      return;
    }
    setMessage(`Akun ${username} berhasil dibuat.`);
    setUsername('');
    setPassword('');
    setLabel('');
    loadUsers();
  };

  const downloadBackup = async () => {
    setMessage('');
    setError('');
    const res = await fetch('/api/admin/backup', {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || 'Gagal mengekspor backup database.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `intorma-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Backup JSON database berhasil diunduh.');
  };

  return (
    <NextAdminShell title="Pengaturan & Backup">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pengaturan, Akun &amp; Backup</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/pengaturan/control-center"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-semibold hover:bg-[var(--surface-hover)]"
          >
            <Settings2 className="size-3.5" aria-hidden="true" />
            Owner Control Center
          </Link>
          <button
            type="button"
            onClick={() => void downloadBackup()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Ekspor Backup JSON
          </button>
        </div>
      </div>

      {message && <p className="text-xs text-[var(--success-fg)]">{message}</p>}
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      <section className="card space-y-4 p-5">
        <h2 className="inline-flex items-center gap-2 text-base font-semibold">
          <ShieldCheck className="size-4 text-[var(--accent)]" aria-hidden="true" />
          Tambah Akun Divisi (OWNER)
        </h2>
        <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (mis. Tim Pasang 1)"
            className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
          />
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
          />
          <input
            required
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min. 8 karakter)"
            className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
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
              className="inline-flex min-h-10 items-center rounded-md border border-[var(--border-strong)] px-4 text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              Buat Akun
            </button>
          </div>
        </form>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-left text-xs">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[10px] uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-3 py-2.5">Username</th>
              <th className="px-3 py-2.5">Label</th>
              <th className="px-3 py-2.5">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {users.map((u) => (
              <tr key={u.username}>
                <td className="px-3 py-2.5 font-mono font-medium">{u.username}</td>
                <td className="px-3 py-2.5">{u.label || '-'}</td>
                <td className="px-3 py-2.5 font-mono">{u.roles.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </NextAdminShell>
  );
}
