import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Check,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  PenTool,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AppLink, useApp } from '../../lib/router';
import { api, setAdminToken } from '../../lib/api';
import { Button } from '../../components/ui/Button';
import { BrandLogo } from '../../components/ui/BrandLogo';
import './AdminLoginPage.css';

const CAPABILITIES = [
  { icon: ClipboardList, title: 'Pesanan', detail: 'Antrean, status, dan deadline.' },
  { icon: Wallet, title: 'Pembayaran', detail: 'Invoice dan verifikasi transfer.' },
  { icon: PenTool, title: 'Produksi', detail: 'Brief desain, SPK, dan QC.' },
  { icon: Boxes, title: 'Operasional', detail: 'Bahan, vendor, dan pengadaan.' },
] as const;

export function AdminLoginPage() {
  const { navigate } = useApp();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const checkStatus = () => {
    setCheckingStatus(true);
    setStatusError('');
    let active = true;
    api
      .adminAuthStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
      })
      .catch(() => {
        if (active) setStatusError('Status konsol tidak dapat diperiksa. Periksa koneksi lalu coba lagi.');
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  };

  useEffect(() => checkStatus(), []);

  const minLengthMet = password.length >= 8;
  const confirmMet = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (checkingStatus || statusError) return;
    if (!password) {
      setError('Masukkan password admin.');
      return;
    }
    if (needsSetup) {
      if (!minLengthMet) {
        setError('Password admin minimal 8 karakter.');
        return;
      }
      if (!confirmMet) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = needsSetup
        ? await api.adminBootstrap(password)
        : await api.adminLogin(password);
      setAdminToken(res.token);
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password tidak valid.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login">
      <header className="admin-login__topbar">
        <AppLink href="/" aria-label="in.torma beranda" className="admin-login__brand">
          <BrandLogo className="h-6 w-auto" />
        </AppLink>
        <div className="admin-login__topmeta">
          <span className="admin-login__internal">
            <span className="live-dot" aria-hidden="true" />
            Konsol internal
          </span>
          <AppLink href="/" className="admin-login__back">
            Kembali ke toko
            <ArrowUpRight aria-hidden="true" />
          </AppLink>
        </div>
      </header>

      <main className="admin-login__grid">
        <section className="admin-login__story" aria-labelledby="admin-login-story-title">
          <div>
            <p className="admin-login__eyebrow">
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Operations console
            </p>
            <h1 id="admin-login-story-title">Produksi, pembayaran, dan keputusan dalam satu alur.</h1>
            <p className="admin-login__lede">
              Konsol operasional in.torma untuk pesanan, produksi cetak, pembayaran, hingga
              keputusan pemilik studio.
            </p>

            <ul className="admin-login__capabilities" aria-label="Modul konsol">
              {CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title}>
                    <Icon aria-hidden="true" />
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="admin-login__note">
            <ShieldCheck aria-hidden="true" />
            <p>
              Akses konsol hanya untuk operator studio. Setiap perubahan tercatat di audit log
              dan dapat ditinjau dari menu Sistem.
            </p>
          </div>
        </section>

        <section className="admin-login__panel" aria-labelledby="admin-login-title">
          <div className="admin-login__card">
            <div className="admin-login__status">
              <span className="admin-login__badge">
                <ShieldCheck aria-hidden="true" />
                {checkingStatus ? 'Memeriksa' : needsSetup ? 'Setup pertama' : 'Sesi operator'}
              </span>
              {checkingStatus && (
                <span className="admin-login__checking" role="status">
                  <span className="admin-login__spinner" aria-hidden="true" />
                  Memeriksa konfigurasi
                </span>
              )}
            </div>

            <h2 id="admin-login-title">{needsSetup ? 'Buat password admin.' : 'Masuk ke konsol.'}</h2>
            <p>
              {needsSetup
                ? 'Atur password pertama untuk mengamankan konsol operasional studio.'
                : 'Gunakan password admin yang sudah tersimpan untuk melanjutkan.'}
            </p>

            {statusError && (
              <div className="admin-login__error" role="alert">
                <AlertCircle aria-hidden="true" />
                <div>
                  <p className="m-0">{statusError}</p>
                  <button
                    type="button"
                    onClick={checkStatus}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2"
                  >
                    Coba periksa lagi
                  </button>
                </div>
              </div>
            )}

            <form className="admin-login__form" onSubmit={handleSubmit} noValidate>
              <div className="admin-login__field">
                <label htmlFor="admin-password">
                  {needsSetup ? 'Password baru' : 'Password admin'}
                  {needsSetup && <span> · minimal 8 karakter</span>}
                </label>
                <div className="admin-login__input">
                  <Lock aria-hidden="true" />
                  <input
                    id="admin-password"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (error) setError('');
                    }}
                    onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                    onBlur={() => setCapsLock(false)}
                    placeholder={needsSetup ? 'Minimal 8 karakter' : 'Masukkan password admin'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    autoFocus
                    disabled={loading || checkingStatus || Boolean(statusError)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'admin-login-error' : undefined}
                  />
                  <button
                    type="button"
                    className="admin-login__reveal"
                    onClick={() => setShowPass((value) => !value)}
                    aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                    aria-pressed={showPass}
                  >
                    {showPass ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div className="admin-login__field">
                  <label htmlFor="admin-password-confirm">Ulangi password</label>
                  <div className="admin-login__input">
                    <Lock aria-hidden="true" />
                    <input
                      id="admin-password-confirm"
                      type={showPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
                        if (error) setError('');
                      }}
                      onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
                      onBlur={() => setCapsLock(false)}
                      placeholder="Ketik ulang password"
                      autoComplete="new-password"
                      disabled={loading || checkingStatus || Boolean(statusError)}
                    />
                  </div>
                </div>
              )}

              {needsSetup && (
                <ul className="admin-login__requirements" aria-label="Syarat password">
                  <li className={minLengthMet ? 'is-met' : undefined}>
                    <Check aria-hidden="true" />
                    Minimal 8 karakter
                  </li>
                  <li className={confirmMet ? 'is-met' : undefined}>
                    <Check aria-hidden="true" />
                    Konfirmasi password cocok
                  </li>
                </ul>
              )}

              {capsLock && <p className="admin-login__caps">Caps Lock aktif.</p>}

              {error && (
                <p className="admin-login__error" id="admin-login-error" role="alert">
                  <AlertCircle aria-hidden="true" />
                  {error}
                </p>
              )}

              <Button
                type="submit"
                size="md"
                loading={loading}
                disabled={checkingStatus || Boolean(statusError)}
                className="admin-login__submit"
              >
                <span>{needsSetup ? 'Simpan & masuk' : 'Masuk ke konsol'}</span>
                {!loading && <ArrowRight aria-hidden="true" className="size-4" />}
              </Button>
            </form>

            <p className="admin-login__secure">
              <ShieldCheck aria-hidden="true" />
              Sesi disimpan di perangkat ini. Keluar dari konsol setelah selesai memakai perangkat
              bersama.
            </p>
          </div>

          <div className="admin-login__foot">
            <span>© {new Date().getFullYear()} in.torma</span>
            <span>Operations console</span>
          </div>
        </section>
      </main>
    </div>
  );
}
