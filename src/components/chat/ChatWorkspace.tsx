import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  X,
} from '../ui/d2-icons';
import { api } from '../../lib/api';
import { formatWaDisplay } from '../../lib/format';
import { messageSnippet, messageTime } from '../../lib/messages';
import { relativeTimeLabel } from '../../lib/live-time';
import { announceNotificationsChanged } from '../../lib/notifications';
import { AppLink } from '../../lib/router';
import type { ChatConversation, ChatMessage, ChatMessageAttachment, InboxThread } from '../../lib/types';
import { ErrorState, LoadingSkeleton } from '../ui/EmptyState';
import { useToast } from '../ui/Toast';

type Mode = 'customer' | 'admin';

interface ChatWorkspaceProps {
  mode: Mode;
  customerWa?: string;
  initialConversationId?: string;
  className?: string;
}

function initials(name: string): string {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'IN';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (same(date, today)) return 'Hari ini';
  if (same(date, yesterday)) return 'Kemarin';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const map = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) map.set(message.id, message);
  return [...map.values()].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Berkas yang sudah terunggah dan siap dilampirkan pada pesan berikutnya. */
interface PendingAttachment {
  code: string;
  name: string;
  mime: string;
  size: number;
  /** URL blob lokal untuk pratinjau optimistic. */
  previewUrl: string;
}

function putFileToDrive(
  uploadUrl: string,
  file: File,
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText || '{}') as { id?: string };
          if (json.id) {
            resolve({ id: json.id });
            return;
          }
        } catch {
          /* jatuh ke reject di bawah */
        }
        reject(new Error('Respons Google Drive tidak menyertakan ID file.'));
      } else {
        reject(new Error('Unggah berkas ke Google Drive gagal.'));
      }
    };
    xhr.onerror = () => reject(new Error('Unggah berkas ke Google Drive gagal.'));
    xhr.send(file);
  });
}

/** Kartu lampiran pada bubble pesan: pratinjau gambar + tautan unduh. */
function MessageAttachmentCard({ attachment }: { attachment: ChatMessageAttachment }) {
  // Pratinjau bisa gagal: berkasnya belum ada di Drive (Drive belum
  // dikonfigurasi), sesinya kedaluwarsa, atau Drive membalas 5xx. Dulu <img>
  // tetap dirender sehingga alt "Pratinjau <nama>" muncul sebagai teks rusak
  // dengan garis cookie berwarna aksen — sudah terlihat di render 390px.
  // Sekarang pratinjau disembunyikan dan hanya tautan unduh yang tampil.
  const [previewBroken, setPreviewBroken] = useState(false);
  useEffect(() => setPreviewBroken(false), [attachment.url]);
  const isImage = Boolean(attachment.url) && attachment.mime.startsWith('image/');
  return (
    <div className="mt-1.5 first:mt-0">
      {isImage && !previewBroken && (
        <img
          src={attachment.url}
          alt={`Pratinjau ${attachment.name}`}
          loading="lazy"
          onError={() => setPreviewBroken(true)}
          className="max-h-48 w-auto max-w-full rounded-[var(--radius-md)] border border-[var(--border)] object-contain"
        />
      )}
      {isImage && previewBroken && (
        <p className="mb-1 text-[11px] text-[var(--text-muted)]">
          Pratinjau tidak tersedia — buka berkasnya untuk melihat.
        </p>
      )}
      <a
        href={attachment.url || undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="relative mt-1.5 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
        title={`Unduh ${attachment.name}`}
      >
        <Download aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-muted)]" />
        <span className="max-w-40 truncate text-[11px] font-medium">{attachment.name}</span>
        <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
          {formatFileSize(attachment.size)}
        </span>
      </a>
    </div>
  );
}

export function ChatWorkspace({
  mode,
  customerWa,
  initialConversationId,
  className = '',
}: ChatWorkspaceProps) {
  const { showToast } = useToast();
  const authWa = mode === 'customer' ? customerWa : undefined;
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [orderThreads, setOrderThreads] = useState<InboxThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewerName, setViewerName] = useState(mode === 'admin' ? 'Studio' : 'Anda');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [listError, setListError] = useState('');
  const [threadError, setThreadError] = useState('');
  const [query, setQuery] = useState('');
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [newWa, setNewWa] = useState('');
  const [opening, setOpening] = useState(false);
  const [newError, setNewError] = useState('');
  const [mobileThread, setMobileThread] = useState(Boolean(initialConversationId));

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);
  const activeIdRef = useRef<string | null>(activeId);
  const loadedRef = useRef(false);

  activeIdRef.current = activeId;

  const activeConversation = conversations.find((conversation) => conversation.id === activeId) ?? null;

  const loadConversations = useCallback(async (): Promise<ChatConversation[]> => {
    const [result, inboxResult] = await Promise.all([
      api.chatConversations(authWa),
      api.inbox(authWa).catch(() => ({ threads: [] as InboxThread[], totalUnread: 0 })),
    ]);
    setConversations(result.conversations);
    setOrderThreads(Array.isArray(inboxResult.threads) ? inboxResult.threads : []);
    return result.conversations;
  }, [authWa]);

  const openConversation = useCallback(
    async (id: string) => {
      activeIdRef.current = id;
      setActiveId(id);
      setMobileThread(true);
      setLoadingThread(true);
      setThreadError('');
      try {
        const page = await api.chatMessages(id, { customerWa: authWa, limit: 30 });
        setMessages(page.messages);
        setCursor(page.next_cursor);
        setHasMore(page.has_more);
        setViewerName(page.viewer.name);
        stickToBottom.current = true;
        await api.chatMarkRead(id, authWa).catch(() => undefined);
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === id ? { ...conversation, unread_count: 0 } : conversation,
          ),
        );
        announceNotificationsChanged();
        requestAnimationFrame(() => {
          const element = scrollRef.current;
          if (element) element.scrollTop = element.scrollHeight;
        });
      } catch (error) {
        setThreadError(error instanceof Error ? error.message : 'Gagal memuat percakapan.');
      } finally {
        setLoadingThread(false);
      }
    },
    [authWa],
  );

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setListError('');
    void (async () => {
      try {
        let list = await loadConversations();
        if (mode === 'customer' && list.length === 0 && customerWa) {
          await api.chatOpen({ customerWa }).catch(() => undefined);
          list = await loadConversations();
        }
        if (!active) return;
        const requested =
          initialConversationId && list.some((item) => item.id === initialConversationId)
            ? initialConversationId
            : null;
        const target = requested ?? activeIdRef.current ?? list[0]?.id ?? null;
        if (target) {
          if (target !== activeIdRef.current) await openConversation(target);
          else if (!loadedRef.current) await openConversation(target);
        }
      } catch (error) {
        if (!active) return;
        setListError(error instanceof Error ? error.message : 'Gagal memuat daftar percakapan.');
      } finally {
        if (active) setLoadingList(false);
      }
    })();
    return () => {
      active = false;
    };
    // initialConversationId sengaja dibaca sekali saat masuk halaman.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerWa, mode, loadConversations, openConversation]);

  useEffect(() => {
    if (!initialConversationId) return;
    const exists = conversations.some((item) => item.id === initialConversationId);
    if (exists && initialConversationId !== activeIdRef.current) {
      void openConversation(initialConversationId);
    }
  }, [conversations, initialConversationId, openConversation]);

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    let cycle = 0;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      const id = activeIdRef.current;
      if (!id) return;
      try {
        const updates = await api.chatUpdates(id, authWa);
        if (!active || activeIdRef.current !== id) return;
        setMessages((current) => mergeMessages(current, updates.messages));
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === id
              ? {
                  ...conversation,
                  unread_count: 0,
                  last_message: updates.conversation.last_message,
                  last_sender: updates.conversation.last_sender,
                  last_message_at: updates.conversation.last_message_at,
                }
              : conversation,
          ),
        );
        await api.chatMarkRead(id, authWa).catch(() => undefined);
        // Segerakkan daftar percakapan (unread & urutan) tiap beberapa siklus saja.
        if ((cycle += 1) % 3 === 0) await loadConversations().catch(() => undefined);
      } catch {
        // Polling bersifat best-effort; thread tetap dapat dikirim/di-refresh manual.
      }
    };
    // Realtime opsional belum aktif (tanpa kredensial Ably); polling terukur 10 detik
    // hanya saat tab terlihat, plus refetch langsung saat tab kembali aktif.
    const timer = window.setInterval(() => void tick(), 10_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [activeId, authWa, loadConversations]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (stickToBottom.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    stickToBottom.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 96;
  };

  const loadOlder = async () => {
    if (!activeId || !cursor || loadingOlder) return;
    const element = scrollRef.current;
    const previousHeight = element?.scrollHeight ?? 0;
    const previousTop = element?.scrollTop ?? 0;
    setLoadingOlder(true);
    try {
      const page = await api.chatMessages(activeId, {
        customerWa: authWa,
        before: cursor,
        limit: 30,
      });
      setMessages((current) => mergeMessages(page.messages, current));
      setCursor(page.next_cursor);
      setHasMore(page.has_more);
      requestAnimationFrame(() => {
        const node = scrollRef.current;
        if (node) node.scrollTop = node.scrollHeight - previousHeight + previousTop;
      });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Gagal memuat pesan lama.', 'error');
    } finally {
      setLoadingOlder(false);
    }
  };

  const clearAttachment = () => {
    if (attachment) URL.revokeObjectURL(attachment.previewUrl);
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAttachFile = async (file: File | null) => {
    if (!file || attaching || sending) return;
    if (file.size > 200 * 1024 * 1024) {
      showToast('Ukuran berkas maksimal 200 MB.', 'error');
      return;
    }
    setAttaching(true);
    try {
      // Identitas: pelanggan lewat nomor WA tersimpan, admin lewat bearer
      // token. Token sesi upload membawa identitas bertanda tangan, jadi
      // berkas yang diunggah tercatat milik pemanggil (lihat routes/drive.ts).
      const session = await api.getUploadSession(mode === 'customer' ? customerWa : undefined);
      if (!session.drive || !session.token) {
        throw new Error('Penyimpanan berkas belum aktif. Hubungi studio lewat WhatsApp.');
      }
      const init = await api.initDriveUpload(session.token, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
      });
      const uploaded = await putFileToDrive(init.uploadUrl, file);
      const finalized = await api.finalizeDriveUpload(session.token, uploaded.id);
      if (attachment) URL.revokeObjectURL(attachment.previewUrl);
      setAttachment({
        code: finalized.code,
        name: finalized.name || file.name,
        mime: finalized.mime || file.type || 'application/octet-stream',
        size: finalized.size || file.size,
        previewUrl: URL.createObjectURL(file),
      });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Berkas gagal diunggah.',
        'error',
      );
    } finally {
      setAttaching(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async () => {
    const body = composer.trim();
    if (!activeId || sending) return;
    // Pesan harus punya teks atau lampiran yang sudah selesai diunggah.
    if (!body && !attachment) return;
    if (attaching) {
      showToast('Tunggu berkas selesai diunggah dulu.', 'error');
      return;
    }
    const clientMessageId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: `local-${clientMessageId}`,
      conversation_id: activeId,
      sender: mode === 'admin' ? 'studio' : 'customer',
      sender_name: viewerName,
      body,
      client_message_id: clientMessageId,
      created_at: new Date().toISOString(),
      attachment: attachment
        ? {
            code: attachment.code,
            name: attachment.name,
            mime: attachment.mime,
            size: attachment.size,
            url: attachment.previewUrl,
          }
        : null,
    };
    const optimisticAttachment = attachment;
    setComposer('');
    setAttachment(null);
    setSending(true);
    setMessages((current) => [...current, optimistic]);
    stickToBottom.current = true;
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === activeId
          ? {
              ...conversation,
              last_message: body || `Lampiran: ${optimisticAttachment?.name ?? ''}`,
              last_sender: optimistic.sender,
              last_message_at: optimistic.created_at,
            }
          : conversation,
      ),
    );
    try {
      const result = await api.chatSend(
        activeId,
        body,
        clientMessageId,
        authWa,
        optimisticAttachment?.code ?? null,
      );
      setMessages((current) =>
        current.map((message) =>
          message.client_message_id === clientMessageId ? result.message : message,
        ),
      );
      if (optimisticAttachment) URL.revokeObjectURL(optimisticAttachment.previewUrl);
      announceNotificationsChanged();
    } catch (error) {
      setMessages((current) =>
        current.filter((message) => message.client_message_id !== clientMessageId),
      );
      setComposer(body);
      setAttachment(optimisticAttachment);
      showToast(error instanceof Error ? error.message : 'Pesan gagal dikirim.', 'error');
    } finally {
      setSending(false);
    }
  };

  const refresh = async () => {
    setListError('');
    try {
      await loadConversations();
      if (activeId) await openConversation(activeId);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Gagal memuat percakapan.');
    }
  };

  const handleOpenNew = async (event: React.FormEvent) => {
    event.preventDefault();
    const target = newWa.trim();
    if (!target || opening) return;
    setOpening(true);
    setNewError('');
    try {
      const result = await api.chatOpen({ adminTargetWa: target });
      await loadConversations();
      setNewWa('');
      await openConversation(result.conversation.id);
    } catch (error) {
      setNewError(error instanceof Error ? error.message : 'Percakapan gagal dibuka.');
    } finally {
      setOpening(false);
    }
  };

  const visibleConversations = conversations.filter((conversation) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${conversation.customer_name} ${conversation.customer_wa} ${conversation.last_message}`
      .toLowerCase()
      .includes(needle);
  });

  const visibleOrderThreads = orderThreads.filter((thread) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${thread.customer_name} ${thread.service_label} ${thread.order_code} ${thread.last_body}`
      .toLowerCase()
      .includes(needle);
  });

  const groupedMessages: Array<{ day: string; messages: ChatMessage[] }> = [];
  for (const message of messages) {
    const day = dayLabel(message.created_at);
    const last = groupedMessages[groupedMessages.length - 1];
    if (last?.day === day) last.messages.push(message);
    else groupedMessages.push({ day, messages: [message] });
  }

  return (
    <section
      aria-label="Percakapan"
      className={`overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] shadow-[var(--shadow-soft)] ${className}`}
    >
      <div
        className={`grid min-h-0 lg:grid-cols-[340px_minmax(0,1fr)] ${
          mobileThread
            ? 'h-full min-h-0 grid-cols-[minmax(0,1fr)]'
            : 'h-auto lg:h-full lg:min-h-0 grid-cols-[minmax(0,1fr)]'
        }`}
      >
        <aside
          className={`flex min-h-0 flex-col border-[var(--border)] lg:border-r ${
            mobileThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="border-b border-[var(--border)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {mode === 'admin' ? 'Konsol studio' : 'Pesan langsung'}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold tracking-[-0.02em]">
                  Percakapan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                aria-label="Muat ulang percakapan"
                className="inline-flex size-11 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
              </button>
            </div>

            <label htmlFor="chat-search" className="sr-only">
              Cari percakapan
            </label>
            <div className="relative mt-3">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                id="chat-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari nama atau nomor"
                className="h-9 w-full rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] pl-9 pr-3 text-xs text-[var(--text-primary)] transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              />
            </div>

            {mode === 'admin' && (
              <form onSubmit={handleOpenNew} className="mt-3 flex gap-1.5">
                <label htmlFor="chat-new-wa" className="sr-only">
                  Nomor WhatsApp pelanggan
                </label>
                <input
                  id="chat-new-wa"
                  type="tel"
                  value={newWa}
                  onChange={(event) => setNewWa(event.target.value)}
                  placeholder="0812… buka chat"
                  className="h-9 min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 text-xs placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={opening || !newWa.trim()}
                  aria-label="Buka percakapan pelanggan"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] text-[var(--on-accent)] disabled:opacity-40"
                >
                  {opening ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Plus aria-hidden="true" className="size-4" />
                  )}
                </button>
              </form>
            )}
            {newError && <p className="mt-2 text-[11px] text-[var(--danger-fg)]">{newError}</p>}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="p-3">
                <LoadingSkeleton rows={4} />
              </div>
            ) : listError ? (
              <div className="p-3">
                <ErrorState description={listError} onRetry={() => void refresh()} />
              </div>
            ) : visibleConversations.length === 0 && visibleOrderThreads.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <MessageSquare
                  aria-hidden="true"
                  className="mx-auto size-6 text-[var(--text-muted)]"
                />
                <p className="mt-3 text-sm font-medium">Belum ada percakapan</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  {mode === 'customer'
                    ? 'Percakapan dibuat otomatis setelah pesanan pertama tercatat.'
                    : 'Buka percakapan dari nomor pelanggan yang sudah memesan atau tunggu pesan WhatsApp masuk.'}
                </p>
                {mode === 'customer' && (
                  <AppLink href="/order" className="btn btn-primary btn-sm mt-4">
                    Mulai pesanan
                  </AppLink>
                )}
              </div>
            ) : (
              <div>
                {visibleConversations.length > 0 && (
                  <ul className="divide-y divide-[var(--border)]">
                    {visibleConversations.map((conversation) => {
                      const active = conversation.id === activeId;
                      const name =
                        mode === 'admin'
                          ? conversation.customer_name || formatWaDisplay(conversation.customer_wa)
                          : 'Tim in.torma';
                      return (
                        <li key={conversation.id}>
                          <button
                            type="button"
                            onClick={() => void openConversation(conversation.id)}
                            aria-current={active ? 'true' : undefined}
                            className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                              active
                                ? 'bg-[var(--accent-soft)]'
                                : 'hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full font-mono text-[10px] font-semibold ${
                                active
                                  ? 'bg-[image:var(--gradient-brand)] text-[var(--on-accent)]'
                                  : 'border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {initials(name)}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-[13px] font-semibold">{name}</span>
                                <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
                                  {relativeTimeLabel(conversation.last_message_at)}
                                </span>
                              </span>
                              <span className="mt-0.5 flex items-center justify-between gap-2">
                                <span className="truncate text-[11px] text-[var(--text-muted)]">
                                  {conversation.last_message || 'Belum ada pesan'}
                                </span>
                                {conversation.unread_count > 0 && (
                                  <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] px-1 font-mono text-[9px] font-semibold text-[var(--on-accent)]">
                                    {conversation.unread_count > 99
                                      ? '99+'
                                      : conversation.unread_count}
                                  </span>
                                )}
                              </span>
                              {mode === 'admin' && (
                                <span className="mt-1 block font-mono text-[9px] text-[var(--text-muted)]">
                                  {formatWaDisplay(conversation.customer_wa)}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {visibleOrderThreads.length > 0 && (
                  <div className={visibleConversations.length > 0 ? 'border-t border-[var(--border)]' : ''}>
                    <p className="px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] bg-[var(--bg-subtle)]">
                      Pesan pesanan ({visibleOrderThreads.length})
                    </p>
                    <ul className="divide-y divide-[var(--border)]">
                      {visibleOrderThreads.map((thread) => (
                        <li key={thread.order_code}>
                          <AppLink
                            href={`/lacak/${encodeURIComponent(thread.order_code)}`}
                            className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[9px] font-semibold text-[var(--text-secondary)]"
                            >
                              SPK
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-[13px] font-semibold">
                                  {mode === 'admin'
                                    ? thread.customer_name || thread.order_code
                                    : thread.service_label || thread.order_code}
                                </span>
                                <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
                                  {relativeTimeLabel(thread.last_at)}
                                </span>
                              </span>
                              <span className="mt-0.5 flex items-center justify-between gap-2">
                                <span className="truncate text-[11px] text-[var(--text-muted)]">
                                  {thread.last_sender === 'studio' ? 'Studio: ' : ''}
                                  {messageSnippet(thread.last_body, 80)}
                                </span>
                                {thread.unread > 0 && (
                                  <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] px-1 font-mono text-[9px] font-semibold text-[var(--on-accent)]">
                                    {thread.unread > 99 ? '99+' : thread.unread}
                                  </span>
                                )}
                              </span>
                              <span className="mt-1 block font-mono text-[9px] text-[var(--text-muted)]">
                                {thread.order_code}
                              </span>
                            </span>
                          </AppLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        <div
          className={`min-h-0 flex-col ${
            mobileThread ? 'flex h-full min-h-0' : 'hidden h-full min-h-0 lg:flex'
          }`}
        >
          {activeConversation ? (
            <>
              <header className="flex h-16 shrink-0 items-center gap-3 border-b border-[var(--border)] px-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => setMobileThread(false)}
                  aria-label="Kembali ke daftar percakapan"
                  className="relative inline-flex size-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)] lg:hidden"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                </button>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[image:var(--gradient-brand)] font-mono text-[10px] font-semibold text-[var(--on-accent)]">
                  {initials(
                    mode === 'admin'
                      ? activeConversation.customer_name || activeConversation.customer_wa
                      : 'Tim in.torma',
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {mode === 'admin'
                      ? activeConversation.customer_name || 'Pelanggan'
                      : 'Tim in.torma'}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">
                    {mode === 'admin'
                      ? formatWaDisplay(activeConversation.customer_wa)
                      : 'Biasanya membalas pada jam kerja'}
                  </p>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-muted)] sm:inline-flex">
                  <span className="size-1.5 rounded-full bg-[var(--success)]" aria-hidden="true" />
                  {activeConversation.status === 'open' ? 'Aktif' : 'Ditutup'}
                </span>
              </header>

              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
                aria-live="polite"
                aria-label="Isi percakapan"
              >
                {loadingThread ? (
                  <LoadingSkeleton rows={5} />
                ) : threadError ? (
                  <ErrorState
                    description={threadError}
                    onRetry={() => void openConversation(activeConversation.id)}
                  />
                ) : (
                  <>
                    {hasMore && (
                      <div className="mb-4 text-center">
                        <button
                          type="button"
                          onClick={() => void loadOlder()}
                          disabled={loadingOlder}
                          className="relative inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-[var(--surface-hover)] disabled:opacity-50"
                        >
                          {loadingOlder && (
                            <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                          )}
                          Muat pesan lama
                        </button>
                      </div>
                    )}

                    {messages.length === 0 ? (
                      <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                        <span className="grid size-12 place-items-center rounded-full border border-[var(--border)]">
                          <MessageSquare
                            aria-hidden="true"
                            className="size-5 text-[var(--text-muted)]"
                          />
                        </span>
                        <p className="mt-3 text-sm font-semibold">Mulai percakapan</p>
                        <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                          {mode === 'customer'
                            ? 'Tanyakan progres, file, atau kebutuhan cetak berikutnya langsung ke studio.'
                            : 'Balas pelanggan dari sini. Pesan akan tersimpan di portal mereka.'}
                        </p>
                      </div>
                    ) : (
                      groupedMessages.map((group) => (
                        <div key={group.day} className="mb-5 last:mb-0">
                          <div className="mb-3 flex items-center gap-3">
                            <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
                            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                              {group.day}
                            </span>
                            <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
                          </div>
                          <ol className="space-y-2">
                            {group.messages.map((message) => {
                              const own =
                                (mode === 'customer' && message.sender === 'customer') ||
                                (mode === 'admin' && message.sender === 'studio');
                              const pending = message.id.startsWith('local-');
                              return (
                                <li
                                  key={message.id}
                                  className={`flex ${own ? 'justify-end' : 'justify-start'}`}
                                >
                                  <div
                                    className={`max-w-[85%] rounded-lg px-3.5 py-2.5 sm:max-w-[72%] ${
                                      own
                                        ? 'rounded-md bg-[image:var(--gradient-brand)] text-[var(--on-accent)]'
                                        : 'rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {!own && mode === 'admin' && (
                                      <p className="mb-1 font-mono text-[9px] uppercase tracking-[0.08em] opacity-60">
                                        {message.sender_name || 'Pelanggan'}
                                      </p>
                                    )}
                                    {message.body && (
                                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                                        {message.body}
                                      </p>
                                    )}
                                    {message.attachment && (
                                      <MessageAttachmentCard attachment={message.attachment} />
                                    )}
                                    <div
                                      className={`mt-1 flex items-center justify-end gap-1 font-mono text-[9px] ${
                                        own ? 'opacity-65' : 'text-[var(--text-muted)]'
                                      }`}
                                    >
                                      <span>{messageTime(message.created_at)}</span>
                                      {own &&
                                        (pending ? (
                                          <Loader2
                                            aria-label="Mengirim"
                                            className="size-2.5 animate-spin"
                                          />
                                        ) : (
                                          <Check aria-label="Terkirim" className="size-2.5" />
                                        ))}
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>

              <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:p-4">
                {activeConversation.status === 'closed' ? (
                  <p className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2.5 text-center text-xs text-[var(--text-muted)]">
                    Percakapan ditutup. Hubungi studio melalui WhatsApp untuk topik baru.
                  </p>
                ) : (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleSend();
                    }}
                    className="flex flex-col"
                  >
                    {!composer.trim() && !attachment && (
                      <div
                        aria-label="Balasan cepat"
                        className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
                      >
                        {(mode === 'customer'
                          ? [
                              'Halo, mau tanya estimasi harga cetak.',
                              'Boleh cek progres pesanan saya?',
                              'Saya mau minta revisi desain.',
                              'Kapan pesanan bisa diambil?',
                            ]
                          : [
                              'Halo, pesanan sudah kami terima dan masuk antrean.',
                              'Desain sudah siap, mohon dicek & dikonfirmasi ya.',
                              'Pesanan sedang dalam proses cetak.',
                              'Pesanan sudah selesai dan siap diambil.',
                            ]
                        ).map((template) => (
                          <button
                            key={template}
                            type="button"
                            onClick={() => setComposer(template)}
                            className="chip comfort-target shrink-0 px-2.5 text-[11px]"
                          >
                            {template.length > 26 ? template.slice(0, 24) + '…' : template}
                          </button>
                        ))}
                      </div>
                    )}
                    {(attachment || attaching) && (
                      <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2">
                        {attaching ? (
                          <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-[var(--text-muted)]" />
                        ) : (
                          <Paperclip aria-hidden="true" className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">
                          {attaching ? 'Mengunggah berkas…' : attachment?.name}
                        </span>
                        {!attaching && attachment && (
                          <>
                            <span className="shrink-0 font-mono text-[9px] text-[var(--text-muted)]">
                              {formatFileSize(attachment.size)}
                            </span>
                            <button
                              type="button"
                              onClick={clearAttachment}
                              aria-label="Buang lampiran"
                              className="comfort-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer before:absolute before:-inset-1 before:content-['']"
                            >
                              <X aria-hidden="true" className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    <div className="flex items-end gap-2">
                      <label htmlFor="chat-attach" className="sr-only">
                        Lampirkan berkas
                      </label>
                      <input
                        ref={fileInputRef}
                        id="chat-attach"
                        type="file"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          void handleAttachFile(file);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={attaching || sending}
                        aria-label="Lampirkan berkas"
                        title="Lampirkan berkas (maks 200 MB)"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        {attaching ? (
                          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                        ) : (
                          <Paperclip aria-hidden="true" className="size-4" />
                        )}
                      </button>
                      <label htmlFor="chat-composer" className="sr-only">
                        Tulis pesan
                      </label>
                      <textarea
                        id="chat-composer"
                        rows={1}
                        value={composer}
                        maxLength={2000}
                        onChange={(event) => setComposer(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            void handleSend();
                          }
                        }}
                        placeholder="Tulis pesan…"
                        className="max-h-32 min-h-11 flex-1 resize-none rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-base sm:text-sm leading-relaxed text-[var(--text-primary)] transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      />
                      <button
                        type="submit"
                        disabled={(!composer.trim() && !attachment) || sending || attaching}
                        aria-label="Kirim pesan"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        {sending ? (
                          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                        ) : (
                          <ArrowUp aria-hidden="true" className="size-4" />
                        )}
                      </button>
                    </div>
                  </form>
                )}
                <p className="mt-1.5 hidden text-right font-mono text-[9px] text-[var(--text-muted)] sm:block">
                  Enter kirim · Shift + Enter baris baru
                </p>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-80 flex-col items-center justify-center px-6 text-center">
              <span className="grid size-12 place-items-center rounded-full border border-[var(--border)]">
                <MessageSquare aria-hidden="true" className="size-5 text-[var(--text-muted)]" />
              </span>
              <p className="mt-3 text-sm font-semibold">Pilih percakapan</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                Pesan pelanggan dan studio tersimpan rapi di sini.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
