import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, CheckCheck, Loader2, MessageCircle, RefreshCw, Send, Inbox } from 'lucide-react';
import { api } from '../../lib/api';
import type { Order, OrderMessage } from '../../lib/types';
import {
  MESSAGE_BODY_MAX,
  messageBodyError,
  normalizeMessageBody,
  quickRepliesFor,
  type MessageViewer,
} from '../../lib/messages';
import { relativeTimeLabel } from '../../lib/live-time';
import { useLiveNow } from '../../lib/use-live-now';
import { tanggalJam } from '../../lib/format';
import { Button } from './Button';
import { Textarea } from './Input';
import { useToast } from './Toast';

interface OrderConversationProps {
  order: Order;
  viewer: MessageViewer;
  /** Dipanggil saat jumlah pesan belum dibaca berubah (0 = sudah dibaca semua). */
  onUnreadChange?: (unread: number) => void;
  className?: string;
}

function appendMessage(prev: OrderMessage[], next: OrderMessage): OrderMessage[] {
  if (prev.some((message) => message.id === next.id)) return prev;
  return [...prev, next];
}

export function OrderConversation({ order, viewer, onUnreadChange, className = '' }: OrderConversationProps) {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const stickBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const liveNow = useLiveNow(30_000);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const onUnreadRef = useRef(onUnreadChange);
  const activeCodeRef = useRef(order.code);

  useEffect(() => {
    onUnreadRef.current = onUnreadChange;
  }, [onUnreadChange]);

  // Saat berpindah pesanan, mulai lagi dari dasar percakapan baru.
  useEffect(() => {
    if (activeCodeRef.current === order.code) return;
    activeCodeRef.current = order.code;
    prevCountRef.current = 0;
    stickBottomRef.current = true;
    setNewBelow(0);
  }, [order.code]);

  const customerWa = viewer === 'customer' ? order.wa : undefined;

  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) {
        setLoading(true);
        setError('');
      }
      try {
        const result = await api.getOrderMessages(order.code, customerWa);
        setMessages(result.messages);
        setLoaded(true);
        const nextUnread = result.unread[viewer] ?? 0;
        setUnread(nextUnread);
        onUnreadRef.current?.(nextUnread);
        if (nextUnread > 0) {
          try {
            await api.markOrderMessagesRead(order.code, customerWa);
            setUnread(0);
            onUnreadRef.current?.(0);
          } catch {
            // Gagal menandai terbaca tidak menghalangi pelanggan membaca percakapan.
          }
        }
      } catch (err) {
        if (!options.silent) {
          setError(err instanceof Error ? err.message : 'Gagal memuat percakapan.');
        }
      } finally {
        if (!options.silent) setLoading(false);
      }
    },
    [customerWa, order.code, viewer],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load({ silent: true });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const element = listRef.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({ top: element.scrollHeight, behavior: reduced ? 'auto' : behavior });
    stickBottomRef.current = true;
    setNewBelow(0);
  }, []);

  const handleListScroll = () => {
    const element = listRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 28;
    stickBottomRef.current = atBottom;
    if (atBottom) setNewBelow(0);
  };

  useEffect(() => {
    const element = listRef.current;
    if (!element) return;
    const previous = prevCountRef.current;
    prevCountRef.current = messages.length;
    if (messages.length === 0) return;

    if (previous === 0 || stickBottomRef.current) {
      const frame = requestAnimationFrame(() => {
        element.scrollTop = element.scrollHeight;
        stickBottomRef.current = true;
        setNewBelow(0);
      });
      return () => cancelAnimationFrame(frame);
    }

    if (messages.length > previous) {
      setNewBelow((count) => count + (messages.length - previous));
    }
  }, [messages.length]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = messageBodyError(draft);
    if (validation) {
      setError(validation);
      textareaRef.current?.focus();
      return;
    }
    const body = normalizeMessageBody(draft);
    setSending(true);
    setError('');
    try {
      const result = await api.sendOrderMessage(order.code, body, customerWa);
      stickBottomRef.current = true;
      setMessages((prev) => appendMessage(prev, result.message));
      setDraft('');
      setUnread(0);
      onUnreadRef.current?.(0);
      showToast(viewer === 'studio' ? 'Balasan terkirim ke pelanggan.' : 'Pesan terkirim ke studio.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim pesan.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSending(false);
    }
  };

  const useTemplate = (template: string) => {
    setDraft(template);
    textareaRef.current?.focus();
  };

  return (
    <section className={`rounded-lg border border-[var(--border)] bg-[var(--bg)] ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]">
            <MessageCircle aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold">
                {viewer === 'studio' ? 'Percakapan Pelanggan' : 'Ruang Kerja Pesanan'}
              </h3>
              {unread > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--danger)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                  <span className="live-dot" aria-hidden="true" />
                  {unread} baru
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {viewer === 'studio'
                ? `Balas ${order.name} soal brief, revisi, atau file pesanan ${order.code}.`
                : 'Diskusikan brief, revisi, dan file langsung dengan studio. Balasan juga dikirim ke WhatsApp Anda.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Muat ulang percakapan"
          title="Muat ulang percakapan"
          disabled={loading}
          className="comfort-target inline-flex size-9 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="relative">
        <div
          ref={listRef}
          aria-live="polite"
          onScroll={handleListScroll}
          className="max-h-80 space-y-3 overflow-y-auto overscroll-contain p-4"
        >
        {loading && !loaded ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            <span>Memuat percakapan…</span>
          </div>
        ) : error && !loaded ? (
          <p role="alert" className="rounded-md border border-[var(--danger)]/30 bg-[var(--danger)]/[0.06] p-3 text-xs text-[var(--danger)]">
            {error}
          </p>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <Inbox aria-hidden="true" className="size-6 text-[var(--text-muted)]" />
            <p className="text-sm font-medium text-[var(--text-secondary)]">Belum ada pesan</p>
            <p className="max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
              {viewer === 'studio'
                ? 'Mulai percakapan untuk mengonfirmasi brief atau mengirim update produksi.'
                : 'Tulis pertanyaan atau update revisi pertama Anda di sini.'}
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const mine = message.sender === viewer;
            const isNewest = index === messages.length - 1;
            const readAt =
              message.sender === 'studio' ? message.read_by_customer_at : message.read_by_studio_at;
            return (
              <div
                key={message.id}
                className={`flex ${mine ? 'justify-end' : 'justify-start'} ${isNewest ? 'message-in' : ''}`}
              >
                <div className={`max-w-[85%] ${mine ? 'items-end text-right' : 'items-start text-left'} flex flex-col gap-1`}>
                  <div
                    className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      mine
                        ? 'rounded-br-md bg-[image:var(--gradient-brand)] text-[var(--on-accent)]'
                        : 'rounded-bl-md border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    {message.body}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                    <span className="font-medium">
                      {mine ? 'Anda' : message.sender === 'studio' ? 'Studio in.torma' : order.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={message.created_at}
                      title={tanggalJam(message.created_at)}
                      className="cursor-help"
                    >
                      {relativeTimeLabel(message.created_at, liveNow)}
                    </time>
                    {mine && (
                      <span title={readAt ? 'Sudah dibaca' : 'Terkirim'} aria-label={readAt ? 'Sudah dibaca' : 'Terkirim'}>
                        {readAt ? (
                          <CheckCheck aria-hidden="true" className="size-3" />
                        ) : (
                          <Check aria-hidden="true" className="size-3" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        </div>

        {newBelow > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="detail-rise absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-[image:var(--gradient-brand)] px-3 py-1.5 text-[11px] font-semibold text-[var(--on-accent)] shadow-lg transition-colors hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 cursor-pointer"
          >
            <ArrowDown aria-hidden="true" className="size-3.5" />
            <span>{newBelow} pesan baru</span>
          </button>
        )}
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 border-t border-[var(--border)] p-4">
        <div className="flex flex-wrap gap-1.5">
          {quickRepliesFor(viewer).map((template) => (
            <button
              key={template}
              type="button"
              onClick={() => useTemplate(template)}
              className="comfort-target rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {template}
            </button>
          ))}
        </div>
        <Textarea
          ref={textareaRef}
          id={`order-message-${viewer}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value.slice(0, MESSAGE_BODY_MAX));
            if (error) setError('');
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          maxLength={MESSAGE_BODY_MAX}
          rows={2}
          placeholder={viewer === 'studio' ? 'Tulis balasan untuk pelanggan…' : 'Tulis pesan untuk studio…'}
          aria-label="Tulis pesan"
          className="min-h-[84px]"
        />
        {error && (
          <p role="alert" className="text-xs text-[var(--danger-fg)]">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {draft.length}/{MESSAGE_BODY_MAX} · Ctrl + Enter
          </span>
          <Button type="submit" size="sm" loading={sending} disabled={draft.trim().length < 2}>
            <Send aria-hidden="true" className="size-3.5" />
            <span>Kirim</span>
          </Button>
        </div>
      </form>
    </section>
  );
}
