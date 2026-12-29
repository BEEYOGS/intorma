import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronRight,
  CreditCard,
  Loader2,
  MessageSquare,
  Package,
  Settings2,
} from '../ui/d2-icons';
import { api } from '../../lib/api';
import {
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  DEFAULT_TIMEZONE,
  isWithinQuietHours,
  quietHoursLabel,
} from '../../lib/quiet-hours';
import { quietHoursEnd, quietHoursEndLabel } from '../../lib/quiet-hours-window';
import { relativeTimeLabel } from '../../lib/live-time';
import { announceNotificationsChanged, NOTIFICATIONS_CHANGED_EVENT } from '../../lib/notifications';
import { AppLink } from '../../lib/router';
import type {
  NotificationItem,
  NotificationKind,
  NotificationPreferences,
} from '../../lib/types';
import { ErrorState, LoadingSkeleton } from '../ui/EmptyState';
import { PushNotifications } from '../ui/PushNotifications';
import { useToast } from '../ui/Toast';

type Mode = 'customer' | 'admin';

interface NotificationCenterProps {
  mode: Mode;
  customerWa?: string;
}

const KIND_META: Record<
  NotificationKind,
  { label: string; icon: typeof Bell }
> = {
  chat: { label: 'Pesan', icon: MessageSquare },
  order: { label: 'Pesanan', icon: Package },
  payment: { label: 'Pembayaran', icon: CreditCard },
  system: { label: 'Sistem', icon: Bell },
};

function resourceHref(item: NotificationItem, mode: Mode): string | null {
  if (item.resource_type === 'chat' && item.resource_id) {
    return mode === 'admin'
      ? `/admin/pesan?chat=${encodeURIComponent(item.resource_id)}`
      : `/chat/${encodeURIComponent(item.resource_id)}`;
  }
  return null;
}

function PreferenceSwitch({
  checked,
  onChange,
  label,
  description,
  disabled,
  flush = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
  disabled: boolean;
  /** True saat dipakai di dalam blok yang menyediakan border sendiri. */
  flush?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 py-3.5 ${
        flush ? '' : 'border-b border-[var(--border)] last:border-b-0'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors before:absolute before:-inset-2.5 before:content-[''] disabled:opacity-50 ${
          checked
            ? 'border-[var(--accent)] bg-[image:var(--gradient-brand)]'
            : 'border-[var(--border-strong)] bg-[var(--surface-hover)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1/2 size-4 -translate-y-1/2 rounded-full bg-[var(--text-primary)] shadow-[var(--v2-elevation-raised)] transition-[left] duration-150 ${
            checked ? 'left-6' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export function NotificationCenter({ mode, customerWa }: NotificationCenterProps) {
  const { showToast } = useToast();
  const authWa = mode === 'customer' ? customerWa : undefined;
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    in_app_enabled: true,
    push_enabled: true,
    quiet_hours_enabled: false,
    quiet_start: DEFAULT_QUIET_START,
    quiet_end: DEFAULT_QUIET_END,
    timezone: DEFAULT_TIMEZONE,
  });
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await api.notifications(authWa);
      setItems(page.items);
      setUnread(page.unread);
      setCursor(page.next_cursor);
      setHasMore(page.has_more);
      setPreferences(page.preferences);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat notifikasi.');
    } finally {
      setLoading(false);
    }
  }, [authWa]);

  useEffect(() => {
    void load();
    const onChanged = () => void load();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await api.notifications(authWa, cursor);
      setItems((current) => [...current, ...page.items]);
      setCursor(page.next_cursor);
      setHasMore(page.has_more);
      setUnread(page.unread);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat notifikasi lama.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const markRead = async (item: NotificationItem) => {
    if (item.read_at) return;
    setItems((current) =>
      current.map((row) =>
        row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row,
      ),
    );
    setUnread((current) => Math.max(0, current - 1));
    try {
      await api.notificationRead(item.id, authWa);
      announceNotificationsChanged();
    } catch {
      // Reload berikutnya mengoreksi status optimistis.
    }
  };

  const markAll = async () => {
    if (unread === 0) return;
    const previous = items;
    const previousUnread = unread;
    setItems((current) =>
      current.map((row) => ({ ...row, read_at: row.read_at ?? new Date().toISOString() })),
    );
    setUnread(0);
    try {
      const result = await api.notificationsReadAll(authWa);
      showToast(
        result.marked > 0 ? `${result.marked} notifikasi ditandai dibaca.` : 'Semua sudah dibaca.',
        'success',
      );
      announceNotificationsChanged();
    } catch (err) {
      setItems(previous);
      setUnread(previousUnread);
      showToast(err instanceof Error ? err.message : 'Gagal menandai notifikasi.', 'error');
    }
  };

  const savePreferences = async (patch: Partial<NotificationPreferences>) => {
    const previous = preferences;
    const next = { ...preferences, ...patch };
    setPreferences(next);
    setSavingPrefs(true);
    try {
      const result = await api.saveNotificationPreferences(patch, authWa);
      setPreferences(result.preferences);
      if (result.preferences.in_app_enabled) await load();
      else {
        setItems([]);
        setUnread(0);
      }
      announceNotificationsChanged();
    } catch (err) {
      setPreferences(previous);
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan preferensi.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const visible = filter === 'unread' ? items.filter((item) => !item.read_at) : items;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] shadow-[var(--shadow-soft)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {unread > 0 ? `${unread} belum dibaca` : 'Semua sudah dibaca'}
            </p>
            <h2 className="mt-1 font-display text-lg font-semibold tracking-[-0.02em]">
              Notifikasi
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full border border-[var(--border)] p-0.5">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'unread', label: 'Belum dibaca' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  aria-pressed={filter === item.key}
                  className={`relative rounded-full px-3 py-2 text-[11px] font-medium transition-colors before:absolute before:-inset-1.5 before:content-[''] ${
                    filter === item.key
                      ? 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void markAll()}
              disabled={unread === 0}
              aria-label="Tandai semua notifikasi sebagai dibaca"
              className="relative inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)] disabled:opacity-40"
            >
              <CheckCheck aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">Tandai semua</span>
            </button>
          </div>
        </header>

        {loading ? (
          <div className="p-4">
            <LoadingSkeleton rows={5} />
          </div>
        ) : error ? (
          <div className="p-4">
            <ErrorState description={error} onRetry={() => void load()} />
          </div>
        ) : visible.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full border border-[var(--border)]">
              {filter === 'unread' ? (
                <BellRing aria-hidden="true" className="size-5 text-[var(--text-muted)]" />
              ) : (
                <Bell aria-hidden="true" className="size-5 text-[var(--text-muted)]" />
              )}
            </span>
            <p className="mt-4 text-sm font-semibold">
              {filter === 'unread' ? 'Tidak ada yang belum dibaca' : 'Belum ada notifikasi'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
              Kabar pesanan, balasan studio, dan pembayaran akan muncul di sini.
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-[var(--border)]">
              {visible.map((item) => {
                const meta = KIND_META[item.kind] ?? KIND_META.system;
                const Icon = meta.icon;
                const href = resourceHref(item, mode);
                const content = (
                  <span className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border ${
                        item.read_at
                          ? 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          : 'border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="text-[13px] font-semibold leading-snug">{item.title}</span>
                        <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
                          {relativeTimeLabel(item.created_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[12px] leading-relaxed text-[var(--text-secondary)]">
                        {item.body}
                      </span>
                      <span className="mt-1.5 flex items-center gap-1.5">
                        <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                          {meta.label}
                        </span>
                        {!item.read_at && (
                          <span
                            aria-label="Belum dibaca"
                            className="size-1.5 rounded-full bg-[image:var(--gradient-brand)]"
                          />
                        )}
                      </span>
                    </span>
                    {href && (
                      <ChevronRight
                        aria-hidden="true"
                        className="mt-2 size-3.5 shrink-0 text-[var(--text-muted)]"
                      />
                    )}
                  </span>
                );
                return (
                  <li key={item.id}>
                    {href ? (
                      <AppLink
                        href={href}
                        onClick={() => void markRead(item)}
                        className={`block px-4 py-3.5 transition-colors hover:bg-[var(--surface-hover)] ${
                          item.read_at ? '' : 'bg-[var(--accent-soft)]/35'
                        }`}
                      >
                        {content}
                      </AppLink>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void markRead(item)}
                        className={`block w-full px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-hover)] ${
                          item.read_at ? '' : 'bg-[var(--accent-soft)]/35'
                        }`}
                      >
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {hasMore && (
              <div className="border-t border-[var(--border)] p-3 text-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="relative inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--surface-hover)] disabled:opacity-50"
                >
                  {loadingMore && <Loader2 aria-hidden="true" className="size-3 animate-spin" />}
                  Muat notifikasi lama
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <aside className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] p-4 shadow-[var(--shadow-soft)]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
          <Settings2 aria-hidden="true" className="size-4 text-[var(--text-muted)]" />
          <h2 className="text-sm font-semibold">Preferensi</h2>
          {savingPrefs && <Loader2 aria-hidden="true" className="ml-auto size-3.5 animate-spin" />}
        </div>
        <PreferenceSwitch
          checked={preferences.in_app_enabled}
          onChange={(next) => void savePreferences({ in_app_enabled: next })}
          label="Notifikasi dalam aplikasi"
          description="Tampilkan lonceng dan riwayat notifikasi di akun ini."
          disabled={savingPrefs}
        />
        <PreferenceSwitch
          checked={preferences.push_enabled}
          onChange={(next) => void savePreferences({ push_enabled: next })}
          label="Notifikasi tembus"
          description="Kirim ke perangkat yang sudah mengizinkan notifikasi. Perangkat tetap bisa dimatikan sendiri."
          disabled={savingPrefs}
        />

        <div className="border-b border-[var(--border)] py-3.5">
          <PreferenceSwitch
            checked={preferences.quiet_hours_enabled}
            onChange={(next) => void savePreferences({ quiet_hours_enabled: next })}
            label="Jam tenang"
            description={
              preferences.quiet_hours_enabled
                ? `Push ditahan ${quietHoursLabel(preferences.quiet_start, preferences.quiet_end)} ${preferences.timezone}. Notifikasi tetap tercatat di aplikasi.`
                : 'Tahan notifikasi tembus pada jam tertentu, mis. malam hari.'
            }
            disabled={savingPrefs || !preferences.push_enabled}
            flush
          />
          {preferences.quiet_hours_enabled && preferences.push_enabled && (
            <div className="mt-3 grid grid-cols-2 gap-2 pl-0">
              <label className="min-w-0">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Mulai
                </span>
                <input
                  type="time"
                  value={preferences.quiet_start}
                  disabled={savingPrefs}
                  onChange={(e) => void savePreferences({ quiet_start: e.target.value })}
                  className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-sm tabular-nums text-[var(--text-primary)] disabled:opacity-50"
                />
              </label>
              <label className="min-w-0">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Selesai
                </span>
                <input
                  type="time"
                  value={preferences.quiet_end}
                  disabled={savingPrefs}
                  onChange={(e) => void savePreferences({ quiet_end: e.target.value })}
                  className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-sm tabular-nums text-[var(--text-primary)] disabled:opacity-50"
                />
              </label>
              <p className="col-span-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
                Zona waktu {preferences.timezone}. Berlaku juga bila melewati tengah malam
                (mis. 21.00–07.00).
                {isWithinQuietHours(new Date(), preferences) ? (
                  <span className="ml-1 font-medium text-[var(--text-secondary)]">
                    Saat ini sedang jam tenang —{' '}
                    {(() => {
                      const end = quietHoursEnd(new Date(), preferences, isWithinQuietHours);
                      return end
                        ? `push ditahan, lalu dikirim pukul ${quietHoursEndLabel(new Date(), end, preferences.timezone)}.`
                        : 'push ditahan.';
                    })()}
                  </span>
                ) : (
                  <span className="ml-1">Push yang tertahan dikirim begitu jam tenang berakhir.</span>
                )}
              </p>
            </div>
          )}
        </div>
        <p className="mt-3 border-t border-[var(--border)] pt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
          Izin browser dan langganan perangkat diatur terpisah. Mematikan preferensi ini tidak
          menghapus langganan yang sudah ada.
        </p>
        <div className="mt-3">
          <PushNotifications context={mode} customerWa={authWa} compact />
        </div>
      </aside>
    </div>
  );
}
