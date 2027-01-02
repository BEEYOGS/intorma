import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, RefreshCw } from './d2-icons';
import { api } from '../../lib/api';
import { relativeTimeLabel } from '../../lib/live-time';
import { useLiveNow } from '../../lib/use-live-now';
import { AppLink } from '../../lib/router';
import { messageSnippet } from '../../lib/messages';
import { EmptyState, LoadingSkeleton } from './EmptyState';
import { Button } from './Button';
import type { InboxThread } from '../../lib/types';

/**
 * Kotak masuk lintas-pesanan. Hanya menampilkan daftar; percakapan penuh tetap
 * memakai OrderConversation di halaman lacak agar tidak ada dua implementasi chat.
 */
export function InboxList({
  viewer,
  customerWa,
}: {
  viewer: 'studio' | 'customer';
  customerWa?: string;
}) {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const now = useLiveNow(60_000);

  const load = useCallback(async () => {
    try {
      const data = await api.inbox(customerWa);
      setThreads(Array.isArray(data.threads) ? data.threads : []);
      setTotalUnread(Number(data.totalUnread ?? 0));
      setError('');
    } catch {
      setError('Kotak masuk belum bisa dimuat. Coba lagi sebentar.');
    } finally {
      setLoading(false);
    }
  }, [customerWa]);

  useEffect(() => {
    load();
  }, [load]);

  // Polling adaptif: berhenti saat tab tidak terlihat agar hemat kuota.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') load();
    };
    const timer = window.setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load]);

  const heading = useMemo(
    () => (viewer === 'studio' ? 'Kotak masuk studio' : 'Pesan saya'),
    [viewer],
  );

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--v2-border-base)] p-6 text-center">
        <p className="text-sm text-[var(--v2-text-muted)]">{error}</p>
        <Button className="mt-4" onClick={() => load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Muat ulang
        </Button>
      </div>
    );
  }

  if (!threads.length) {
    return (
      <EmptyState
        title="Belum ada percakapan"
        description="Percakapan muncul di sini setelah ada pesan pada salah satu pesanan."
      />
    );
  }

  return (
    <section aria-label={heading} className="overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--v2-border-muted)] px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-[var(--v2-text-base)]">{heading}</h2>
        <span className="font-mono text-2xs tabular-nums text-[var(--v2-text-faint)]">
          {totalUnread > 0 ? `${totalUnread} belum dibaca` : 'Semua terbaca'}
        </span>
      </header>
      <ul className="divide-y divide-[var(--v2-border-muted)]">
        {threads.map((thread) => (
          <li key={thread.order_code}>
            <AppLink
              href={`/lacak/${encodeURIComponent(thread.order_code)}`}
              className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--v2-row-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--v2-border-focus)]"
            >
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-[var(--v2-text-base)]">
                    {viewer === 'studio' ? thread.customer_name || thread.order_code : thread.service_label || thread.order_code}
                  </span>
                  <time
                    className="shrink-0 font-mono text-2xs tabular-nums text-[var(--v2-text-faint)]"
                    dateTime={thread.last_at}
                  >
                    {relativeTimeLabel(thread.last_at, now)}
                  </time>
                </span>
                <span className="mt-0.5 block truncate text-xs text-[var(--v2-text-muted)]">
                  {thread.last_sender === 'studio' ? 'Studio: ' : ''}
                  {messageSnippet(thread.last_body, 90)}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-2xs tabular-nums text-[var(--v2-text-faint)]">{thread.order_code}</span>
                  {thread.unread > 0 && (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-[4px] bg-[var(--v2-bg-accent)] px-1.5 font-mono text-2xs font-semibold tabular-nums text-white">
                      {thread.unread}
                    </span>
                  )}
                </span>
              </span>
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
