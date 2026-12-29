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
    <div className="flex min-h-dvh flex-col justify-between bg-[#080808] px-4 py-8 text-[var(--v2-text-base)]">
      <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between">
        <Link href="/" aria-label="in.torma beranda" className="inline-flex shrink-0 items-center">
          <img
            src="/int.svg"
            alt="in.torma"
            width={11811}
            height={2545}
            className="block h-6 w-auto select-none object-contain"
            draggable={false}
          />
        </Link>
        <Link
          href="/"
          className="text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-text-base)]"
        >
          Kembali ke toko
        </Link>
      </div>

      <main className="mx-auto w-full max-w-sm">
        <div className="oc-card space-y-6 p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-muted)]">
              <Lock className="size-3.5" aria-hidden="true" />
              Akses Konsol Admin
            </p>
            <h1 className="text-2xl font-semibold tracking-[-0.025em]">Masuk Admin</h1>
            <p className="text-[13px] leading-5 text-[var(--v2-text-muted)]">
              Kelola pesanan, layanan, pembayaran, dan operasional studio.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-medium text-[var(--v2-text-muted)]">Password</span>
              <input
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password admin"
                className="oc-input h-11 px-3 text-sm"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2.5 py-2 text-xs text-[var(--v2-danger-fg)]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="oc-btn oc-btn-primary h-11 w-full text-sm font-semibold disabled:opacity-50"
            >
              {loading ? 'Memeriksa…' : 'Masuk ke Konsol'}
            </button>
          </form>
        </div>
      </main>

      <p className="text-center font-mono text-[11px] text-[var(--v2-text-faint)]">
        in.torma Operations Console
      </p>
    </div>
  );
}
