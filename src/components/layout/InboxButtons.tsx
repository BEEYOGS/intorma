import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, MessageSquare } from '../ui/d2-icons';
import { api, getAdminToken } from '../../lib/api';
import { AppLink, useApp } from '../../lib/router';
import { NOTIFICATIONS_CHANGED_EVENT } from '../../lib/notifications';

interface InboxButtonsProps {
  mode: 'customer' | 'admin';
  customerWa?: string;
  chatHref: string;
  notificationsHref: string;
  className?: string;
}

function Badge({ count }: { count: number }) {
  if (!Number.isFinite(count) || count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-1 font-mono text-[9px] font-semibold leading-none tabular-nums text-[var(--v2-danger-fg)] shadow-[var(--v2-elevation-raised)]"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function InboxButtons({
  mode,
  customerWa,
  chatHref,
  notificationsHref,
  className = '',
}: InboxButtonsProps) {
  const { location } = useApp();
  const [chatUnread, setChatUnread] = useState(0);
  const [notificationUnread, setNotificationUnread] = useState(0);
  const enabled = mode === 'admin' ? Boolean(getAdminToken()) : Boolean(customerWa);
  const inFlightRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);

  const refresh = useCallback(
    async (force = false) => {
      if (!enabled || inFlightRef.current) return;
      if (!force && Date.now() - lastFetchedAtRef.current < 2_000) return;
      inFlightRef.current = true;
      lastFetchedAtRef.current = Date.now();
      try {
        const [chat, notifications] = await Promise.all([
          api.chatUnread(mode === 'customer' ? customerWa : undefined),
          api.notificationUnread(mode === 'customer' ? customerWa : undefined),
        ]);
        setChatUnread(Number.isFinite(chat?.total) ? chat.total : 0);
        setNotificationUnread(Number.isFinite(notifications?.total) ? notifications.total : 0);
      } catch {
        // Header tidak boleh memunculkan error global hanya karena badge gagal dimuat.
      } finally {
        inFlightRef.current = false;
      }
    },
    [customerWa, enabled, mode],
  );

  useEffect(() => {
    if (!enabled) {
      setChatUnread(0);
      setNotificationUnread(0);
      return;
    }
    void refresh(false);
    const onChanged = () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void refresh(true);
      }, 250);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh(false);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(false);
    }, 30_000);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refresh, location.pathname]);

  if (!enabled) return null;

  return (
    <div className={`flex items-center gap-0.5 ${className}`}>
      <AppLink
        href={chatHref}
        aria-label={`Buka pesan${chatUnread > 0 ? `, ${chatUnread} belum dibaca` : ''}`}
        title="Pesan"
        className="comfort-target relative inline-flex size-9 items-center justify-center rounded-[4px] before:absolute before:-inset-1 before:content-[''] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] sm:size-10"
      >
        <MessageSquare aria-hidden="true" className="size-[18px]" />
        <Badge count={chatUnread} />
      </AppLink>
      <AppLink
        href={notificationsHref}
        aria-label={`Buka notifikasi${notificationUnread > 0 ? `, ${notificationUnread} belum dibaca` : ''}`}
        title="Notifikasi"
        className="comfort-target relative inline-flex size-9 items-center justify-center rounded-[4px] before:absolute before:-inset-1 before:content-[''] text-[var(--v2-text-muted)] transition-colors hover:bg-[var(--v2-sidebar-hover)] hover:text-[var(--v2-text-base)] sm:size-10"
      >
        <Bell aria-hidden="true" className="size-[18px]" />
        <Badge count={notificationUnread} />
      </AppLink>
    </div>
  );
}
