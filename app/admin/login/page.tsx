'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock } from '../../../src/components/ui/d2-icons';
import { NEXT_ADMIN_TOKEN_KEY } from '../../_components/NextAdminShell';

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        roles?: string[];
        error?: string;
      };
      if (!res.ok || !json.token) {
        setError(json.error || 'Login gagal.');
        return;
      }
      window.sessionStorage.setItem(NEXT_ADMIN_TOKEN_KEY, json.token);
      if (json.roles?.includes('FIELD_TEAM') && json.roles.length === 1) {
        router.replace('/admin/lapangan');
      } else {
        router.replace('/admin');
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-4">
      <div className="card w-full max-w-sm space-y-5 p-6">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-muted)]">
            <Lock className="size-3.5" aria-hidden="true" />
            Konsol Admin in.torma
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Masuk Admin</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Password</span>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs text-[var(--danger-fg)]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Memeriksa…' : 'Masuk'}
          </button>
        </form>

        <Link href="/" className="block text-center text-xs text-[var(--text-muted)] hover:underline">
          ← Kembali ke storefront
        </Link>
      </div>
    </div>
  );
}
