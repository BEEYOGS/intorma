import { useCallback, useEffect, useState } from 'react';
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
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 font-mono text-[9px] font-semibold leading-none text-[var(--on-accent)] shadow-[var(--v2-elevation-raised)]"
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

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const [chat, notifications] = await Promise.all([
        api.chatUnread(mode === 'customer' ? customerWa : undefined),
        api.notificationUnread(mode === 'customer' ? customerWa : undefined),
      ]);
      setChatUnread(chat.total);
      setNotificationUnread(notifications.total);
    } catch {
      // Header tidak boleh memunculkan error global hanya karena badge gagal dimuat.
    }
  }, [customerWa, enabled, mode]);

  useEffect(() => {
    if (!enabled) {
      setChatUnread(0);
      setNotificationUnread(0);
      return;
    }
    void refresh();
    const onChanged = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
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
        className="comfort-target relative inline-flex size-9 items-center justify-center rounded-full before:absolute before:-inset-1 before:content-[''] text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-on-soft)] sm:size-10"
      >
        <MessageSquare aria-hidden="true" className="size-[18px]" />
        <Badge count={chatUnread} />
      </AppLink>
      <AppLink
        href={notificationsHref}
        aria-label={`Buka notifikasi${notificationUnread > 0 ? `, ${notificationUnread} belum dibaca` : ''}`}
        title="Notifikasi"
        className="comfort-target relative inline-flex size-9 items-center justify-center rounded-full before:absolute before:-inset-1 before:content-[''] text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-on-soft)] sm:size-10"
      >
        <Bell aria-hidden="true" className="size-[18px]" />
        <Badge count={notificationUnread} />
      </AppLink>
    </div>
  );
}
