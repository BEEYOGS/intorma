import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { api, setAdminToken } from '../../lib/api';
import { Button } from '../../components/ui/Button';
import { FormField, Input } from '../../components/ui/Input';
import { BrandLogo } from '../../components/ui/BrandLogo';

export function AdminLoginPage() {
  const { navigate } = useApp();
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('Masukkan password admin.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.adminLogin(password);
      setAdminToken(res.token);
      navigate('/admin');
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
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <Lock className="size-3.5" />
              <span className="font-mono text-xs">Akses Konsol Admin</span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.025em]">Masuk Admin</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Kelola pesanan, layanan, pembayaran, dan laporan operasional studio.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField id="admin-password" label="Password" required error={error}>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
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

            <Button type="submit" loading={loading} className="w-full">
              <span>Masuk ke Konsol</span>
              <ArrowRight className="size-4" />
            </Button>
          </form>
        </div>
      </main>

      <p className="text-center font-mono text-xs text-[var(--text-muted)]">
        in.torma Operations Console
      </p>
    </div>
  );
}
