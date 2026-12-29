import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  Smartphone,
} from './d2-icons';
import { useToast } from './Toast';
import {
  disableWebPush,
  enableWebPush,
  readPushStatus,
  sendTestPush,
  syncWebPush,
  type PushStatus,
} from '../../lib/push';

type PushAction = 'enable' | 'test' | 'disable' | null;

interface PushNotificationsProps {
  context: 'admin' | 'customer';
  /** Wajib untuk konteks pelanggan agar langganan terikat ke pesanannya. */
  customerWa?: string;
  /** Versi ringkas untuk header portal / kartu pelacakan. */
  compact?: boolean;
  className?: string;
}

const HIDDEN_FOR_CUSTOMER: ReadonlyArray<PushStatus['state']> = [
  'unsupported',
  'insecure',
  'server-off',
];

export function PushNotifications({
  context,
  customerWa,
  compact = false,
  className = '',
}: PushNotificationsProps) {
  const { showToast } = useToast();
  const [status, setStatus] = useState<PushStatus>({
    state: 'checking',
    message: 'Memeriksa dukungan notifikasi di perangkat ini…',
  });
  const [busy, setBusy] = useState<PushAction>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const next = await readPushStatus();
    if (!mounted.current) return next;
    setStatus(next);
    return next;
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const next = await readPushStatus();
      if (!active) return;
      setStatus(next);
      if (next.state === 'subscribed') {
        // Server bisa saja baru di-reset; daftarkan ulang endpoint yang masih hidup.
        await syncWebPush(context === 'customer' ? customerWa : undefined);
      }
    })();
    return () => {
      active = false;
    };
  }, [context, customerWa]);

  const handleEnable = useCallback(async () => {
    setBusy('enable');
    try {
      const result = await enableWebPush(context === 'customer' ? customerWa : undefined);
      if (result.ok) {
        if (mounted.current) {
          setStatus({ state: 'subscribed', message: result.message, config: status.config });
        }
        showToast(result.message, 'success');
        try {
          const test = await sendTestPush(context === 'customer' ? customerWa : undefined);
          if (test.sent > 0) {
            showToast('Satu notifikasi uji sedang dikirim ke perangkat ini.', 'info');
          }
        } catch {
          // Langganan tetap tersimpan; tes bisa dicoba manual.
        }
        await refresh();
      } else {
        if (mounted.current) setStatus({ state: result.state, message: result.message, config: status.config });
        showToast(result.message, result.state === 'error' ? 'error' : 'info');
      }
    } catch {
      showToast('Gagal mengaktifkan notifikasi tembus. Coba lagi.', 'error');
      await refresh();
    } finally {
      if (mounted.current) setBusy(null);
    }
  }, [context, customerWa, refresh, showToast, status.config]);

  const handleTest = useCallback(async () => {
    setBusy('test');
    try {
      const result = await sendTestPush(context === 'customer' ? customerWa : undefined);
      if (result.sent > 0) {
        showToast('Notifikasi uji terkirim. Cek bilah notifikasi perangkat.', 'success');
      } else {
        showToast('Server menerima permintaan, tetapi belum ada perangkat yang bisa dikirimi.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim notifikasi uji.', 'error');
      await refresh();
    } finally {
      if (mounted.current) setBusy(null);
    }
  }, [context, customerWa, refresh, showToast]);

  const handleDisable = useCallback(async () => {
    setBusy('disable');
    try {
      const result = await disableWebPush(context === 'customer' ? customerWa : undefined);
      showToast(result.message, result.ok ? 'success' : 'error');
      await refresh();
    } catch {
      showToast('Gagal mematikan notifikasi di perangkat ini.', 'error');
    } finally {
      if (mounted.current) setBusy(null);
    }
  }, [context, customerWa, refresh, showToast]);

  if (status.state === 'checking') {
    return (
      <section
        aria-busy="true"
        className={`relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] ${compact ? 'p-3.5' : 'p-4'} ${className}`}
      >
        <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
          Memeriksa notifikasi tembus…
        </div>
      </section>
    );
  }

  if (context === 'customer' && HIDDEN_FOR_CUSTOMER.includes(status.state)) return null;

  const subscribed = status.state === 'subscribed';
  const canToggle = (status.state === 'default' || subscribed) && busy === null;
  const showDetails = !compact;

  return (
    <section
      aria-label="Notifikasi tembus"
      className={`relative overflow-hidden rounded-lg border bg-[var(--bg)] ${compact ? 'p-3.5' : 'p-4'} ${
        subscribed
          ? 'border-[var(--success)]/25'
          : status.state === 'denied'
            ? 'border-[var(--warning)]/30'
            : 'border-[var(--border)]'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-10 -top-16 size-40 rounded-full blur-2xl ${
          subscribed ? 'bg-[var(--success)]/10' : 'bg-[image:var(--gradient-brand)]/10'
        }`}
      />
      <div
        className={`relative grid items-start ${
          compact ? 'gap-x-3 gap-y-2.5 grid-cols-[auto_minmax(0,1fr)]' : 'flex gap-3'
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 grid shrink-0 place-items-center rounded-full border ${compact ? 'size-7' : 'size-9'} ${
            subscribed
              ? 'border-[var(--success)]/30 bg-[var(--success)]/10 text-[var(--success)]'
              : status.state === 'denied'
                ? 'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]'
                : 'border-[var(--accent)]/25 bg-[image:var(--gradient-brand)]/10 text-[var(--accent)]'
          }`}
        >
          {subscribed ? <BellRing className="size-4" /> : <BellOff className={compact ? 'size-3.5' : 'size-4'} />}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
                  Notifikasi tembus
                </h3>
                {compact && <Toggle />}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                    subscribed
                      ? 'bg-[var(--success)]/10 text-[var(--success-fg)]'
                      : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                  }`}
                >
                  {subscribed ? 'Aktif' : 'Belum aktif'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {subscribed
                  ? 'Kabar pesanan tetap masuk ke perangkat ini walau aplikasi sedang ditutup.'
                  : context === 'admin'
                    ? 'Pesanan baru, pesan pelanggan, dan proof langsung masuk ke perangkat ini.'
                    : status.message}
              </p>
            </div>
            {!compact && <Toggle />}
          </div>

          {!subscribed && status.state !== 'default' && (
            <StatusHint state={status.state} message={status.message} admin={context === 'admin'} />
          )}

          {subscribed && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleTest}
                disabled={busy !== null}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                {busy === 'test' ? (
                  <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                ) : (
                  <Send aria-hidden="true" className="size-3" />
                )}
                Kirim tes
              </button>
              <button
                type="button"
                onClick={handleDisable}
                disabled={busy !== null}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                {busy === 'disable' ? (
                  <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                ) : (
                  <BellOff aria-hidden="true" className="size-3" />
                )}
                Matikan di perangkat ini
              </button>
            </div>
          )}

          {showDetails && !subscribed && status.state === 'default' && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <CheckCircle2 aria-hidden="true" className="size-3 text-[var(--success)]" />
              Tanpa spam. Bisa dimatikan kapan saja dari perangkat ini.
            </p>
          )}
        </div>
      </div>
    </section>
  );

  function Toggle() {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={subscribed}
        aria-label={subscribed ? 'Matikan notifikasi tembus' : 'Aktifkan notifikasi tembus'}
        onClick={subscribed ? handleDisable : handleEnable}
        disabled={!canToggle}
        className={`relative shrink-0 rounded-full border transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] disabled:cursor-not-allowed disabled:opacity-60 ${
          compact ? 'mt-0 h-6 w-10' : 'mt-0.5 h-7 w-12'
        } ${
          subscribed
            ? 'border-[var(--success)]/40 bg-[var(--success)]'
            : 'border-[var(--border-strong)] bg-[var(--surface-hover)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute grid place-items-center rounded-full bg-[var(--text-primary)] shadow-[var(--v2-elevation-raised)] transition-transform ${
            compact ? 'top-0.5 size-5' : 'top-0.5 size-5.5'
          } ${subscribed ? (compact ? 'translate-x-4.5' : 'translate-x-5.5') : 'translate-x-0.5'}`}
        >
          {(busy === 'enable' || busy === 'disable') && (
            <Loader2 className="size-3 animate-spin text-[var(--accent)]" />
          )}
        </span>
      </button>
    );
  }
}

function StatusHint({
  state,
  message,
  admin,
}: {
  state: PushStatus['state'];
  message: string;
  admin: boolean;
}) {
  if (state === 'needs-install') {
    return (
      <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface-hover)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        <p className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <Smartphone aria-hidden="true" className="size-3.5 text-[var(--accent)]" />
          Pasang dulu di Layar Utama
        </p>
        <p className="mt-1">
          iPhone/iPad: buka di Safari → tombol Bagikan → <strong>Tambah ke Layar Utama</strong> → buka
          in.torma dari ikon tersebut → aktifkan notifikasi.
        </p>
      </div>
    );
  }
  if (state === 'denied') {
    return (
      <div className="mt-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning)]/5 px-3 py-2 text-[11px] leading-relaxed text-[var(--warning)]">
        <p className="flex items-center gap-1.5 font-medium">
          <ShieldAlert aria-hidden="true" className="size-3.5" />
          Izin diblokir browser
        </p>
        <p className="mt-1">
          Buka ikon gembok / setelan situs di bilah alamat → izin Notifikasi → <strong>Izinkan</strong>,
          lalu muat ulang halaman ini.
        </p>
      </div>
    );
  }
  if (state === 'server-off') {
    return (
      <div className="mt-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning)]/5 px-3 py-2 text-[11px] leading-relaxed text-[var(--warning)]">
        <p className="flex items-center gap-1.5 font-medium">
          <AlertCircle aria-hidden="true" className="size-3.5" />
          Server belum siap
        </p>
        <p className="mt-1">
          {admin
            ? 'Lengkapi VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, dan VAPID_SUBJECT di environment server, lalu restart.'
            : message}
        </p>
      </div>
    );
  }
  if (state === 'unsupported' || state === 'insecure' || state === 'error') {
    return (
      <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
        {message}
      </p>
    );
  }
  return null;
}
