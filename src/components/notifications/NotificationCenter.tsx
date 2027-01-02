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
import { TimePicker } from '../ui/TimePicker';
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
        flush ? '' : 'border-b-[0.5px] border-[var(--v2-border-muted)] last:border-b-0'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-[var(--v2-text-base)]">{label}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={`relative mt-0.5 h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? 'border-[var(--v2-bg-accent)] bg-[var(--v2-bg-accent)]'
            : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full transition-[left,background-color] duration-150 ${
            checked ? 'left-[18px] bg-[#ffffff]' : 'left-0.5 bg-[var(--v2-text-muted)]'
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
      if (page.preferences) setPreferences(page.preferences);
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
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <section className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-[0.5px] border-[var(--v2-border-muted)] px-4 py-4 sm:px-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-faint)]">
              {unread > 0 ? `${unread} belum dibaca` : 'Semua sudah dibaca'}
            </p>
            <h2 className="mt-1 text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
              Kotak masuk
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5">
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
                  className={`relative min-h-8 cursor-pointer rounded-[4px] px-3 text-xs font-medium transition-colors before:absolute before:-inset-y-2 before:content-[''] ${
                    filter === item.key
                      ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                      : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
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
              className="relative inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 text-[11px] font-medium text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] disabled:cursor-not-allowed disabled:opacity-40"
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
            <span className="mx-auto grid size-12 place-items-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)]">
              {filter === 'unread' ? (
                <BellRing aria-hidden="true" className="size-5 text-[var(--v2-text-muted)]" />
              ) : (
                <Bell aria-hidden="true" className="size-5 text-[var(--v2-text-muted)]" />
              )}
            </span>
            <p className="mt-4 text-sm font-semibold text-[var(--v2-text-base)]">
              {filter === 'unread' ? 'Tidak ada yang belum dibaca' : 'Belum ada notifikasi'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[var(--v2-text-muted)]">
              Kabar pesanan, balasan studio, dan pembayaran akan muncul di sini.
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-[var(--v2-border-muted)]">
              {visible.map((item) => {
                const meta = KIND_META[item.kind] ?? KIND_META.system;
                const Icon = meta.icon;
                const href = resourceHref(item, mode);
                const content = (
                  <span className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-[6px] border-[0.5px] ${
                        item.read_at
                          ? 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]'
                          : 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="text-[13px] font-medium leading-snug text-[var(--v2-text-base)]">
                          {item.title}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--v2-text-faint)]">
                          {relativeTimeLabel(item.created_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--v2-text-muted)]">
                        {item.body}
                      </span>
                      <span className="mt-1.5 flex items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                          {meta.label}
                        </span>
                        {!item.read_at && (
                          <span
                            aria-label="Belum dibaca"
                            className="size-1.5 rounded-full bg-[var(--v2-bg-accent)]"
                          />
                        )}
                      </span>
                    </span>
                    {href && (
                      <ChevronRight
                        aria-hidden="true"
                        className="mt-2 size-3.5 shrink-0 text-[var(--v2-text-faint)]"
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
                        className={`block px-4 py-3.5 transition-colors hover:bg-[var(--v2-row-hover)] ${
                          item.read_at ? '' : 'bg-[var(--v2-info-bg)]/40'
                        }`}
                      >
                        {content}
                      </AppLink>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void markRead(item)}
                        className={`block w-full cursor-pointer px-4 py-3.5 text-left transition-colors hover:bg-[var(--v2-row-hover)] ${
                          item.read_at ? '' : 'bg-[var(--v2-info-bg)]/40'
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
              <div className="border-t-[0.5px] border-[var(--v2-border-muted)] p-3 text-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="relative inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-3 text-[11px] font-medium text-[var(--v2-text-muted)] transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] disabled:opacity-50"
                >
                  {loadingMore && <Loader2 aria-hidden="true" className="size-3 animate-spin" />}
                  Muat notifikasi lama
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <aside className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4">
        <div className="flex items-center gap-2 border-b-[0.5px] border-[var(--v2-border-muted)] pb-3">
          <Settings2 aria-hidden="true" className="size-4 text-[var(--v2-text-faint)]" />
          <h2 className="text-[13px] font-semibold text-[var(--v2-text-base)]">Preferensi</h2>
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

        <div className="border-b-[0.5px] border-[var(--v2-border-muted)] py-3.5">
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
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                  Mulai
                </span>
                <TimePicker
                  aria-label="Jam tenang mulai"
                  value={preferences.quiet_start}
                  disabled={savingPrefs}
                  onChange={(val) => void savePreferences({ quiet_start: val })}
                />
              </label>
              <label className="min-w-0">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                  Selesai
                </span>
                <TimePicker
                  aria-label="Jam tenang selesai"
                  value={preferences.quiet_end}
                  disabled={savingPrefs}
                  onChange={(val) => void savePreferences({ quiet_end: val })}
                />
              </label>
              <p className="col-span-2 text-[10px] leading-relaxed text-[var(--v2-text-faint)]">
                Zona waktu {preferences.timezone}. Berlaku juga bila melewati tengah malam
                (mis. 21.00–07.00).
                {isWithinQuietHours(new Date(), preferences) ? (
                  <span className="ml-1 font-medium text-[var(--v2-text-muted)]">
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
        <p className="mt-3 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3 text-[10px] leading-relaxed text-[var(--v2-text-faint)]">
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
